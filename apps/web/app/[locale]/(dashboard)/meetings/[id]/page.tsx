import { cookies } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/meetings/status-badge';
import { TranscriptView } from '@/components/meetings/transcript-view';
import { SummaryCard } from '@/components/meetings/summary-card';
import { ActionListWrapper } from '@/components/meetings/action-list-wrapper';
import { EmailPreview } from '@/components/meetings/email-preview';
import type { MeetingStatus, ActionItem } from '@/types/database';
import { RetryButton } from '@/components/meetings/retry-button';
import { MeetingChat } from '@/components/meetings/meeting-chat';
import { IntegrationDispatch } from '@/components/meetings/integration-dispatch';

export default async function MeetingDetailPage({
  params,
}: {
  params: { id: string; locale: string };
}) {
  const t = await getTranslations('meeting');
  const cookieStore = await cookies();
  const isDemo = cookieStore.get('demo_mode')?.value === 'true';

  if (isDemo) {
    const mockMeeting = {
      id: params.id,
      title: 'Demo Meeting',
      status: 'completed' as MeetingStatus,
      created_at: new Date().toISOString(),
      summary: 'Bu bir demo toplantısıdır. MeetMind platformunun nasıl çalıştığını görmeniz için oluşturulmuştur.',
      key_decisions: ['Platform test edilecek', 'Demo modu incelenecek'],
      transcript: 'Konuşmacı 1: Merhaba, MeetMind demomuza hoş geldiniz.\nKonuşmacı 2: Merhaba, teşekkürler. Nasıl çalışıyor?\nKonuşmacı 1: Yüklediğiniz ses kayıtlarını analiz edip özetler ve aksiyon maddeleri çıkarır.',
      transcript_segments: [
        { text: 'Merhaba, MeetMind demomuza hoş geldiniz.', start: 0, end: 3, speaker: 'Speaker 1' },
        { text: 'Merhaba, teşekkürler. Nasıl çalışıyor?', start: 4, end: 7, speaker: 'Speaker 2' },
        { text: 'Yüklediğiniz ses kayıtlarını analiz edip özetler ve aksiyon maddeleri çıkarır.', start: 8, end: 12, speaker: 'Speaker 1' }
      ]
    };
    
    const mockActionItems: ActionItem[] = [
      {
        id: '1',
        meeting_id: mockMeeting.id,
        user_id: 'demo-user',
        title: 'Demo modunu keşfet',
        description: null,
        assignee_name: null,
        assignee_email: null,
        assignee_id: null,
        status: 'completed',
        priority: 'medium',
        due_date: null,
        completed_at: mockMeeting.created_at,
        ai_extracted: true,
        confidence: 1,
        created_at: mockMeeting.created_at,
        updated_at: mockMeeting.created_at,
      },
    ];
    
    return (
      <div className="px-4 py-6 sm:p-6 max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-bold text-slate-100">{mockMeeting.title}</h1>
            <p className="text-slate-500 text-sm mt-1">
              {new Date(mockMeeting.created_at).toLocaleDateString('en-US', {
                weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
              })}
            </p>
          </div>
          <StatusBadge meetingId={mockMeeting.id} initialStatus={mockMeeting.status} />
        </div>

        <SummaryCard summary={mockMeeting.summary} keyDecisions={mockMeeting.key_decisions} />
        
        <div>
          <h2 className="text-xs font-semibold text-phosphor uppercase tracking-wide mb-3">
            {t('sections.actions')}
          </h2>
          <ActionListWrapper meetingId={mockMeeting.id} initialItems={mockActionItems} />
        </div>

        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
            {t('sections.transcript')}
          </h2>
          <TranscriptView
            transcript={mockMeeting.transcript}
            transcriptSegments={mockMeeting.transcript_segments as any}
          />
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const [meetingRes, profileRes] = await Promise.all([
    supabase
      .from('meetings')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', user!.id)
      .single(),
    supabase
      .from('profiles')
      .select('slack_webhook_url, notion_api_key, notion_database_id')
      .eq('id', user!.id)
      .single(),
  ]);

  const meeting = meetingRes.data;
  if (!meeting) notFound();

  const profile = profileRes.data;
  const hasSlack = !!profile?.slack_webhook_url;
  const hasNotion = !!profile?.notion_api_key && !!profile?.notion_database_id;

  const { data: actionItems } = await supabase
    .from('action_items')
    .select('*')
    .eq('meeting_id', params.id)
    .order('created_at');

  const items: ActionItem[] = actionItems ?? [];
  const keyDecisions = Array.isArray(meeting.key_decisions) ? meeting.key_decisions as string[] : [];

  const participantEmails = Array.isArray(meeting.participants)
    ? (meeting.participants as Array<{ email?: string }>).map((p) => p.email).filter(Boolean) as string[]
    : [];

  return (
    <div className="px-4 py-6 sm:p-6 max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-100">{meeting.title}</h1>
          <p className="text-slate-500 text-sm mt-1">
            {new Date(meeting.created_at).toLocaleDateString('en-US', {
              weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
            })}
          </p>
        </div>
        <StatusBadge meetingId={meeting.id} initialStatus={meeting.status as MeetingStatus} />
      </div>

      {/* Error state */}
      {meeting.status === 'failed' && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/20 p-4">
          <p className="text-sm text-red-400">
            {meeting.error_message ?? 'İşlem sırasında bir hata oluştu.'}
          </p>
          {meeting.audio_file_path && (
            <RetryButton meetingId={meeting.id} />
          )}
        </div>
      )}

      {/* Processing state */}
      {['queued', 'transcribing', 'summarizing'].includes(meeting.status) && (
        <div className="rounded-2xl bg-obsidian-800/40 border border-obsidian-700 p-8 text-center">
          <div className="w-8 h-8 border-2 border-phosphor border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-400 text-sm">Processing your meeting... this may take a few minutes.</p>
        </div>
      )}

      {/* Summary */}
      {meeting.summary ? (
        <SummaryCard summary={meeting.summary} keyDecisions={keyDecisions} />
      ) : meeting.status === 'completed' ? (
        <p className="text-slate-500 text-sm">{t('detail.noSummary')}</p>
      ) : null}

      {/* Actions */}
      {meeting.status === 'completed' && (
        <div>
          <h2 className="text-xs font-semibold text-phosphor uppercase tracking-wide mb-3">
            {t('sections.actions')}
          </h2>
          <ActionListWrapper meetingId={meeting.id} initialItems={items} />
        </div>
      )}

      {/* Transcript */}
      {meeting.transcript && (
        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
            {t('sections.transcript')}
          </h2>
          <TranscriptView
            transcript={meeting.transcript}
            transcriptSegments={meeting.transcript_segments as any}
          />
        </div>
      )}

      {/* Integrations dispatch */}
      {meeting.status === 'completed' && (
        <IntegrationDispatch
          meetingId={meeting.id}
          hasSlack={hasSlack}
          hasNotion={hasNotion}
          locale={params.locale}
        />
      )}

      {/* Send email */}
      {meeting.status === 'completed' && (
        <div>
          <h2 className="text-xs font-semibold text-phosphor uppercase tracking-wide mb-3">
            {t('sections.sendEmail')}
          </h2>
          <EmailPreview
            meetingId={meeting.id}
            defaultRecipients={participantEmails}
            actionItems={items}
          />
        </div>
      )}

      {/* AI Chat Bot */}
      {meeting.transcript && (
        <MeetingChat meetingId={meeting.id} />
      )}
    </div>
  );
}
