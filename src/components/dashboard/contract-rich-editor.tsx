import type { ReactNode } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Redo,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeEditorContent } from "@/lib/contract-content";

type ContractRichEditorProps = {
  initialContent: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
};

function Tool({
  onClick,
  active,
  label,
  disabled,
  children,
}: {
  onClick: () => void;
  /** Leave out for one-shot actions (undo, redo); pass for switches so the pressed state is announced. */
  active?: boolean;
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" className="bp-ctr-tool" onClick={onClick} title={label} aria-label={label} aria-pressed={active} disabled={disabled}>
      {children}
    </button>
  );
}

function Separator() {
  return <span className="bp-ctr-tool-sep" aria-hidden="true" />;
}

/** The contract text editor: paste from Word and the bold, lists and headings are kept. Styles: dashboard-contracts.css. */
export function ContractRichEditor({
  initialContent,
  onChange,
  placeholder = "Lipește textul din Word sau scrie-l aici. Pune {{client_name}} acolo unde vine numele clientului.",
  className,
}: ContractRichEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder }),
    ],
    content: normalizeEditorContent(initialContent),
    // The toolbar shows which formats apply where the cursor is, so it has to follow every change.
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Textul contractului",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  if (!editor) return null;

  return (
    <div className={cn("bp-ctr-editor", className)}>
      <div className="bp-ctr-toolbar" role="toolbar" aria-label="Formatarea textului">
        <Tool onClick={() => editor.chain().focus().undo().run()} label="Anulează ultima modificare (Ctrl+Z)" disabled={!editor.can().undo()}>
          <Undo aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().redo().run()} label="Refă modificarea (Ctrl+Y)" disabled={!editor.can().redo()}>
          <Redo aria-hidden />
        </Tool>
        <Separator />

        <Tool onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} label="Titlu de capitol">
          <Heading2 aria-hidden />
        </Tool>
        <Separator />

        <Tool onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="Îngroșat (Ctrl+B)">
          <Bold aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="Înclinat (Ctrl+I)">
          <Italic aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} label="Subliniat (Ctrl+U)">
          <UnderlineIcon aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} label="Tăiat cu o linie">
          <Strikethrough aria-hidden />
        </Tool>
        <Separator />

        <Tool onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label="Listă cu puncte">
          <List aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label="Listă numerotată">
          <ListOrdered aria-hidden />
        </Tool>
        <Separator />

        <Tool onClick={() => editor.chain().focus().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })} label="Aliniază la stânga">
          <AlignLeft aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })} label="Așază pe mijloc">
          <AlignCenter aria-hidden />
        </Tool>
        <Tool onClick={() => editor.chain().focus().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })} label="Aliniază la dreapta">
          <AlignRight aria-hidden />
        </Tool>
      </div>

      <EditorContent editor={editor} className="bp-ctr-editor-body" data-lenis-prevent />
    </div>
  );
}
