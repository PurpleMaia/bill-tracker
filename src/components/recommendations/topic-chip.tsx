import { Droplets, Fish, HeartHandshake, LifeBuoy, MapPinned, School, Sprout, Store, Tag, Tractor, type LucideIcon } from 'lucide-react';
import { RECOMMENDATION_TOPICS } from '@/lib/bills/recommendation-topics';

/** One picture per topic, the same wherever the topic shows. Keywords share Tag. */
const PICTURE: Record<string, LucideIcon> = {
  'food-access': HeartHandshake,
  'farmer-support': Tractor,
  'local-food-system': Store,
  'soil-ecosystem': Sprout,
  'land-access': MapPinned,
  'farm-to-school': School,
  'aquaponics-fishpond': Fish,
  'emergency-preparedness': LifeBuoy,
  water: Droplets,
};

/** A topic as a small round picture and its name. `label` is a topic label or a
    keyword; `full` spells it out where there is room. */
export function TopicName({ label, full }: { label: string; full?: boolean }) {
  const topic = RECOMMENDATION_TOPICS.find((t) => t.label === label);
  const Picture = (topic && PICTURE[topic.id]) ?? Tag;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-olive text-ink">
        <Picture className="h-3.5 w-3.5" />
      </span>
      <span className="truncate">{(!full && topic?.short) || label}</span>
    </span>
  );
}

/** The outline round a topic that can be pressed: Find Bills and the topic picker share it. */
export const TOPIC_CHIP =
  'inline-flex h-8 max-w-full items-center rounded-full border border-rule-strong bg-paper-raised pl-[3px] pr-3 text-[13px] font-semibold transition-colors duration-100 hover:bg-paper-sunk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-olive-dark aria-pressed:bg-olive-soft';
