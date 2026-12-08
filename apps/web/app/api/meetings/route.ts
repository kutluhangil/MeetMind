import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isDemoUser, demoForbiddenResponse } from '@/lib/demo';

const FREE_PLAN_LIMIT = 5;

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (isDemoUser(user)) return demoForbiddenResponse();

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') ?? '1');
  const limit = parseInt(searchParams.get('limit') ?? '10');
  const search = searchParams.get('search')?.trim() ?? '';
  const status = searchParams.get('status') ?? '';
  const from = (page - 1) * limit;

  let query = supabase
    .from('meetings')
    .select('*', { count: 'exact' })
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range(from, from + limit - 1);

  if (search) query = query.ilike('title', `%${search}%`);
  if (status) query = query.eq('status', status as import('@/types/database').MeetingStatus);

  const { data: meetings, error, count } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ meetings: meetings ?? [], total: count ?? 0, page });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (isDemoUser(user)) return demoForbiddenResponse();

  // Check plan limits
  const { data: planData } = await admin.rpc('get_user_plan', { p_user_id: user.id });
  const plan = (planData as string | null) ?? 'free';

  if (plan === 'free') {
    const { data: usageData } = await admin.rpc('get_monthly_usage', { p_user_id: user.id });
    const usage = (usageData as number | null) ?? 0;
    if (usage >= FREE_PLAN_LIMIT) {
      return NextResponse.json(
        { error: 'Monthly meeting limit reached. Upgrade to Pro for unlimited meetings.' },
        { status: 403 }
      );
    }
  }

  const body = await req.json() as {
    title: string;
    language?: 'tr' | 'en' | 'auto';
    audioFilePath: string;
    audioFileSize?: number;
    participants?: Array<{ name: string; email?: string }>;
    templateType?: string;
  };

  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert({
      user_id: user.id,
      title: body.title,
      language: body.language ?? 'auto',
      audio_file_path: body.audioFilePath,
      audio_file_size: body.audioFileSize ?? null,
      participants: body.participants ?? null,
      template_type: body.templateType ?? 'general',
      status: 'pending',
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Log usage
  await admin.from('usage_logs').insert({
    user_id: user.id,
    action: 'meeting_created',
    period_year: new Date().getFullYear(),
    period_month: new Date().getMonth() + 1,
  });

  // Enqueue transcription job — skip if file isn't uploaded yet
  if (body.audioFilePath === '__pending__') {
    return NextResponse.json({ meeting, workerQueued: false }, { status: 201 });
  }

  let workerQueued = false;
  let warning: string | undefined;
  const workerUrl = `${process.env.WORKER_INTERNAL_URL ?? 'http://localhost:3002'}/enqueue`;
  try {
    const enqueueRes = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-worker-secret': process.env.WORKER_API_SECRET ?? '',
      },
      body: JSON.stringify({
        queue: 'transcription',
        jobName: `transcription:${meeting.id}`,
        data: {
          meetingId: meeting.id,
          audioFilePath: body.audioFilePath,
          language: body.language ?? 'auto',
          userId: user.id,
          templateType: body.templateType ?? 'general',
        },
      }),
    });

    if (enqueueRes.ok) {
      await supabase
        .from('meetings')
        .update({ status: 'queued' })
        .eq('id', meeting.id);
      workerQueued = true;
    } else {
      const errText = await enqueueRes.text().catch(() => '');
      console.error('[meetings POST] Worker enqueue failed:', enqueueRes.status, errText);
      warning = 'Meeting created, but transcription worker returned an error. You can retry later.';
    }
  } catch (err) {
    console.error('[meetings POST] Worker unreachable:', err);
    warning = 'Meeting created, but transcription worker is unreachable. You can retry later.';
  }

  return NextResponse.json(
    { meeting, workerQueued, ...(warning ? { warning } : {}) },
    { status: 201 }
  );
}
