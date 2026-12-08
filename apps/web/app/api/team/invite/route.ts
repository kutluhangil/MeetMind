import { createElement } from 'react';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isDemoUser, demoForbiddenResponse } from '@/lib/demo';
import { InviteEmail } from '@/emails/invite';
import { RESEND_FROM } from '@/lib/resend';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (isDemoUser(user)) return demoForbiddenResponse();

  const body = await req.json() as { email?: string };
  const email = body.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: 'Email required' }, { status: 400 });

  // Find the org this user owns
  const { data: org } = await supabase
    .from('organizations')
    .select('id, name')
    .eq('owner_id', user.id)
    .single();

  if (!org) return NextResponse.json({ error: 'No organization found' }, { status: 404 });

  // Check if user already exists in system
  const { data: inviteeProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .single();

  if (inviteeProfile) {
    const { error } = await supabase.from('org_members').upsert({
      org_id: org.id,
      user_id: inviteeProfile.id,
      role: 'member',
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, invited: true });
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    return NextResponse.json({
      invited: false,
      warning: 'RESEND_API_KEY is not configured; invitation email was not sent.',
    });
  }

  const { data: inviterProfile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single();

  const inviterName = inviterProfile?.full_name || user.email || 'A teammate';
  const origin = process.env.NEXT_PUBLIC_URL || new URL(req.url).origin;
  const inviteUrl = `${origin.replace(/\/$/, '')}/register?email=${encodeURIComponent(email)}&org=${encodeURIComponent(org.id)}`;

  try {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const html = renderToStaticMarkup(
      createElement(InviteEmail, {
        inviterName,
        orgName: org.name || 'your team',
        inviteUrl,
      })
    );

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [email],
        subject: `You're invited to join ${org.name || 'MeetMind'}`,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text().catch(() => '');
      console.error('[team/invite] Resend API error:', resendRes.status, errText);
      return NextResponse.json(
        { error: 'Failed to send invitation email via Resend.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, invited: true });
  } catch (err) {
    console.error('[team/invite] Failed to send invitation email:', err);
    return NextResponse.json(
      { error: 'Failed to send invitation email.' },
      { status: 500 }
    );
  }
}
