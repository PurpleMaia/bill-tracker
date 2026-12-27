'use client';

import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { testimonyExtensions } from '@/lib/testimony/tiptap-extensions';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/core/utils';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';

const FONT_OPTIONS = [
  { label: 'Standard font', value: 'default' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Courier New', value: '"Courier New", monospace' },
];

const HEADING_OPTIONS = [
  { label: 'Text', value: 'p' },
  { label: 'Heading 1', value: '1' },
  { label: 'Heading 2', value: '2' },
  { label: 'Heading 3', value: '3' },
];

interface TestimonyEditorProps {
  /** Tiptap JSON to load once on mount (render only after the draft has loaded). */
  initialContent: unknown | null;
  onChange: (json: unknown) => void;
}

function MarkButton({
  editor,
  active,
  onClick,
  label,
  className,
  children,
}: {
  editor: Editor;
  active: boolean;
  onClick: () => void;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={label}
      aria-pressed={active}
      disabled={!editor.isEditable}
      onClick={onClick}
      className={cn('h-9 w-9 shrink-0 p-0', active && 'bg-ulu-100 text-ulu', className)}
    >
      {children}
    </Button>
  );
}

export function TestimonyEditor({ initialContent, onChange }: TestimonyEditorProps) {
  const editor = useEditor({
    extensions: testimonyExtensions,
    content: (initialContent as object) ?? '',
    immediatelyRender: false,
    // v3 stopped re-rendering on every transaction by default; the toolbar reads
    // editor.isActive() during render, so without this its buttons go stale.
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: instance }) => onChange(instance.getJSON()),
    editorProps: {
      attributes: {
        class: cn(
          'min-h-[45vh] px-4 py-4 text-base leading-relaxed focus:outline-none sm:min-h-[52vh] sm:px-6 sm:py-5',
          '[&_h1]:text-3xl [&_h1]:font-bold [&_h1]:my-3',
          '[&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:my-3',
          '[&_h3]:text-xl [&_h3]:font-semibold [&_h3]:my-2',
          '[&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
        ),
      },
    },
  });

  if (!editor) return null;

  const activeHeading = editor.isActive('heading', { level: 1 })
    ? '1'
    : editor.isActive('heading', { level: 2 })
      ? '2'
      : editor.isActive('heading', { level: 3 })
        ? '3'
        : 'p';

  const activeFont =
    FONT_OPTIONS.find((f) => f.value !== 'default' && editor.isActive('textStyle', { fontFamily: f.value }))
      ?.value ?? 'default';

  return (
    <div className="rounded-xl border border-rule-strong bg-card focus-within:ring-2 focus-within:ring-ring">
      {/* Always one row. Phones and small tablets keep style, bold, italic and the lists. */}
      <div className="flex items-center gap-1 border-b px-2 py-1.5" role="toolbar" aria-label="Formatting">
        <Select
          value={activeFont}
          onValueChange={(value) => {
            if (value === 'default') editor.chain().focus().unsetFontFamily().run();
            else editor.chain().focus().setFontFamily(value).run();
          }}
        >
          <SelectTrigger className="hidden h-9 w-[150px] text-[13px] lg:flex" aria-label="Font">
            <SelectValue placeholder="Font" />
          </SelectTrigger>
          <SelectContent>
            {FONT_OPTIONS.map((font) => (
              <SelectItem key={font.value} value={font.value} className="text-sm">
                {font.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={activeHeading}
          onValueChange={(value) => {
            if (value === 'p') editor.chain().focus().setParagraph().run();
            else editor.chain().focus().toggleHeading({ level: Number(value) as 1 | 2 | 3 }).run();
          }}
        >
          <SelectTrigger className="h-9 w-[116px] text-[13px] sm:w-[130px]" aria-label="Text style">
            <SelectValue placeholder="Style" />
          </SelectTrigger>
          <SelectContent>
            {HEADING_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="text-sm">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Separator orientation="vertical" className="mx-1 h-6" />

        <MarkButton editor={editor} label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold className="h-4 w-4" />
        </MarkButton>
        <MarkButton editor={editor} label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic className="h-4 w-4" />
        </MarkButton>
        <MarkButton editor={editor} className="hidden sm:inline-flex md:hidden lg:inline-flex" label="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <UnderlineIcon className="h-4 w-4" />
        </MarkButton>
        <MarkButton editor={editor} className="hidden sm:inline-flex md:hidden lg:inline-flex" label="Strikethrough" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough className="h-4 w-4" />
        </MarkButton>

        <Separator orientation="vertical" className="mx-1 h-6" />

        <MarkButton editor={editor} label="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List className="h-4 w-4" />
        </MarkButton>
        <MarkButton editor={editor} label="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered className="h-4 w-4" />
        </MarkButton>

        <Separator orientation="vertical" className="mx-1 hidden h-6 sm:block md:hidden lg:block" />

        <MarkButton editor={editor} className="hidden sm:inline-flex md:hidden lg:inline-flex" label="Undo" active={false} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 className="h-4 w-4" />
        </MarkButton>
        <MarkButton editor={editor} className="hidden sm:inline-flex md:hidden lg:inline-flex" label="Redo" active={false} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 className="h-4 w-4" />
        </MarkButton>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
