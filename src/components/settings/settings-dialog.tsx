'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/contexts/auth-context';
import { toast } from '@/hooks/use-toast';
import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';
import { FADE_IN } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EditProfilePanel } from '@/components/auth/edit-profile-dialog';
import { isProfileIncomplete } from '@/lib/auth/profile';
import { Button } from '@/components/ui/button';
import { InterestsEditor, type InterestsValue } from '@/components/recommendations/interests-editor';
import { normalizeInterests } from '@/lib/bills/recommendation-topics';
import type { PreferencesPatch } from '@/types/preferences';

export type SettingsTab = 'preferences' | 'interests' | 'profile';

/** Each tab scrolls on its own, so the tabs themselves stay in reach. */
const PANEL = cn('mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 data-[state=inactive]:hidden md:px-6', FADE_IN);

interface SettingsDialogProps {
  /** The open tab, or null when the dialog is closed. */
  tab: SettingsTab | null;
  onTabChange: (tab: SettingsTab | null) => void;
}

/** Personal preference toggles (AI, comment emails, board view) — the Settings dialog's
 *  Preferences tab. */
function PreferencesPanel() {
  const { preferences, updatePreferences } = useAuth();
  const loading = preferences === null;

  const handleToggle = async (patch: PreferencesPatch) => {
    try {
      await updatePreferences(patch);
    } catch (e) {
      console.error('Failed to update preferences:', e);
      toast({
        title: 'Could not save setting',
        description: 'Please try again.',
        variant: 'destructive',
        duration: 5000,
      });
    }
  };

  return (
    <div className="flex flex-col gap-6 py-2">
      {/* AI Features */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="ai-opt-in" className="text-sm font-medium">
            Enable AI features
          </Label>
          <Switch
            id="ai-opt-in"
            disabled={loading}
            checked={preferences?.ai_opt_in ?? false}
            onCheckedChange={(checked) => handleToggle({ ai_opt_in: checked })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Turn on AI-assisted summaries and testimony help. Off by default.
        </p>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="ai-info" className="border-b-0">
            <AccordionTrigger className="text-xs py-2">
              What does AI do &amp; how are models hosted?
            </AccordionTrigger>
            <AccordionContent className="text-xs text-muted-foreground space-y-2">
              <p className="font-medium text-foreground">When enabled, AI provides:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <span className="font-medium">Bill summaries</span>: plain-language
                  summaries of bills, translating legal text and summarizing key status.
                </li>
                <li>
                  <span className="font-medium">Testimony assistance</span>: drafting
                  help and suggestions for written testimony.
                </li>
              </ul>

              <p className="font-medium text-foreground pt-1">How
                our models are hosted</p>
              <p>
                Inference runs locally on our Maui cluster. Your
                data never leaves to a mainland data center, and 
                your testimonies are never used to train models.
              </p>
              <p>
                We reuse an existing open model rather than training our own, so we add
                nothing to that one-time training footprint, and we keep our own carbon-
                use low through caching and smaller models.
              </p>
              <p>
                AI output can be inaccurate,
                so always review before relying on it or submitting testimony. You can 
                turn this off at anytime.
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      {/* Comment emails — the in-app notification in the account menu always shows. */}
      <section className="flex flex-col gap-2 border-t pt-4">
        <div className="flex items-center justify-between">
          <Label htmlFor="email-comment-notifications" className="text-sm font-medium">
            Email me about new comments
          </Label>
          <Switch
            id="email-comment-notifications"
            disabled={loading}
            checked={preferences?.email_comment_notifications ?? true}
            onCheckedChange={(checked) => handleToggle({ email_comment_notifications: checked })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          When a teammate comments on a bill you track in your organization. You&apos;ll
          still see it in your account menu either way.
        </p>
      </section>

      {/* Board Display */}
      <section className="flex flex-col gap-2 border-t pt-4">
        <div className="flex items-center justify-between">
          <Label htmlFor="detailed-view" className="text-sm font-medium">
            Detailed kanban columns
          </Label>
          <Switch
            id="detailed-view"
            disabled={loading}
            checked={preferences?.kanban_detailed_view ?? false}
            onCheckedChange={(checked) =>
              handleToggle({ kanban_detailed_view: checked })
            }
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Shows in-depth bill statuses, highlighting each committee that a bill has to pass through. Off by default for a simpler view.
        </p>
      </section>
    </div>
  );
}

/** Topics and keywords behind the recommended bills. Save stays put while they scroll. */
function InterestsPanel() {
  const { preferences, updatePreferences } = useAuth();
  const loading = preferences === null;
  const queryClient = useQueryClient();

  const saved: InterestsValue = normalizeInterests({
    topics: preferences?.interest_topics,
    keywords: preferences?.interest_keywords,
  });
  const [interests, setInterests] = useState<InterestsValue>(saved);
  const [savingInterests, setSavingInterests] = useState(false);
  // Seed the draft once preferences arrive (they may load after mount).
  const [seeded, setSeeded] = useState(!loading);
  useEffect(() => {
    if (!seeded && preferences) {
      setInterests(saved);
      setSeeded(true);
    }
  }, [seeded, preferences]); // eslint-disable-line react-hooks/exhaustive-deps

  const interestsDirty =
    interests.topics.join('\n') !== saved.topics.join('\n') ||
    interests.keywords.join('\n') !== saved.keywords.join('\n');

  const saveInterests = async () => {
    // Save stays clickable even when nothing looks changed: a keyword typed but
    // not yet added only lands in `interests` when the input blurs on mousedown,
    // so a disabled button would swallow that click.
    if (!interestsDirty) {
      toast({ title: 'No changes to save', duration: 3000 });
      return;
    }
    setSavingInterests(true);
    try {
      await updatePreferences({
        interest_topics: interests.topics,
        interest_keywords: interests.keywords,
        mark_onboarded: true,
      });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      toast({ title: 'Interests saved', duration: 3000 });
    } catch (e) {
      console.error('Failed to save interests:', e);
      toast({
        title: 'Could not save interests',
        description: 'Please try again.',
        variant: 'destructive',
        duration: 5000,
      });
    } finally {
      setSavingInterests(false);
    }
  };

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 md:px-6">
        <p className="text-sm text-muted-foreground">
          Pick topics and add your own keywords to get recommended bills.
        </p>
        <InterestsEditor value={interests} onChange={setInterests} disabled={loading || savingInterests} />
      </div>
      <div className="flex shrink-0 justify-end border-t border-rule px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6">
        <Button className="max-md:h-11 max-md:w-full" disabled={loading || savingInterests} onClick={saveInterests}>
          {savingInterests ? 'Saving...' : 'Save interests'}
        </Button>
      </div>
    </>
  );
}

/**
 * Everything about you, one tab per kind of setting. Preferences leads: board
 * view and AI are what people most often come here for. The avatar menu's
 * Settings items open it straight onto the matching tab.
 */
export function SettingsDialog({ tab, onTabChange }: SettingsDialogProps) {
  const { user } = useAuth();
  const close = () => onTabChange(null);

  return (
    <SwipeSheet open={tab !== null} onClose={close} size="narrow" header={<SheetHeading>Settings</SheetHeading>}>
      <Tabs value={tab ?? 'preferences'} onValueChange={(v) => onTabChange(v as SettingsTab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="h-11 shrink-0 gap-5 px-4 md:px-6">
          <TabsTrigger value="preferences" className="px-0">Preferences</TabsTrigger>
          <TabsTrigger value="interests" className="px-0">Interests</TabsTrigger>
          <TabsTrigger value="profile" className="gap-1.5 px-0">
            Profile
            {isProfileIncomplete(user) && (
              <>
                <span aria-hidden className="h-2 w-2 rounded-full bg-yellow-400" />
                <span className="sr-only">(incomplete)</span>
              </>
            )}
          </TabsTrigger>
        </TabsList>
        {/* forceMount + hidden: switching tabs keeps unsaved interests and names. */}
        <TabsContent value="preferences" forceMount className={PANEL}>
          <PreferencesPanel />
        </TabsContent>
        <TabsContent value="interests" forceMount className={cn('mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden', FADE_IN)}>
          <InterestsPanel />
        </TabsContent>
        <TabsContent value="profile" forceMount className={PANEL}>
          <EditProfilePanel onSaved={close} />
        </TabsContent>
      </Tabs>
    </SwipeSheet>
  );
}
