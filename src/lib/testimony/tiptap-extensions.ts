import StarterKit from '@tiptap/starter-kit';
import { FontFamily, TextStyle } from '@tiptap/extension-text-style';

/**
 * The one Tiptap schema for testimony. The editor and the preview must build
 * from the same list, or the preview cannot render what the editor saved.
 *
 * Tiptap v3's StarterKit bundles Underline (used here) plus Link, ListKeymap
 * and TrailingNode, which v2's did not. Those three stay off so saved documents
 * keep the shape the PDF/DOCX export (`lib/testimony-export/blocks.ts`) reads:
 * no `link` marks and no auto-appended empty paragraph.
 */
export const testimonyExtensions = [
  StarterKit.configure({
    blockquote: false,
    codeBlock: false,
    code: false,
    horizontalRule: false,
    link: false,
    listKeymap: false,
    trailingNode: false,
  }),
  TextStyle,
  FontFamily,
];
