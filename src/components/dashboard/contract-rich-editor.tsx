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

function ToolBtn({
  onClick,
  active,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
        active
          ? "bg-[#0f1730]/10 text-[#0f1730] dark:bg-white/10 dark:text-gray-100"
          : "text-gray-500 hover:bg-[#0f1730]/5 hover:text-[#0f1730] dark:hover:bg-white/5 dark:hover:text-gray-200"
      )}
    >
      {children}
    </button>
  );
}

export function ContractRichEditor({
  initialContent,
  onChange,
  placeholder = "Paste from Word or type your contract. Use {{client_name}} for placeholders.",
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
    editorProps: {
      attributes: {
        class:
          "min-h-[320px] outline-none text-sm leading-relaxed text-gray-800 dark:text-gray-200",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  if (!editor) return null;

  const icon = "h-4 w-4";

  return (
    <div className={cn("overflow-hidden rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800", className)}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-gray-200 dark:border-gray-600 bg-gray-50/80 dark:bg-gray-800/80 px-2 py-2">
        <ToolBtn onClick={() => editor.chain().focus().undo().run()} title="Undo (Ctrl+Z)">
          <Undo className={icon} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().redo().run()} title="Redo (Ctrl+Y)">
          <Redo className={icon} />
        </ToolBtn>
        <div className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-600" />

        <ToolBtn
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor.isActive("heading", { level: 2 })}
          title="Heading"
        >
          <Heading2 className={icon} />
        </ToolBtn>
        <div className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-600" />

        <ToolBtn
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold className={icon} />
        </ToolBtn>
        <ToolBtn
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic className={icon} />
        </ToolBtn>
        <ToolBtn
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          active={editor.isActive("underline")}
          title="Underline (Ctrl+U)"
        >
          <UnderlineIcon className={icon} />
        </ToolBtn>
        <ToolBtn
          onClick={() => editor.chain().focus().toggleStrike().run()}
          active={editor.isActive("strike")}
          title="Strikethrough"
        >
          <Strikethrough className={icon} />
        </ToolBtn>
        <div className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-600" />

        <ToolBtn
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive("bulletList")}
          title="Bullet list"
        >
          <List className={icon} />
        </ToolBtn>
        <ToolBtn
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive("orderedList")}
          title="Numbered list"
        >
          <ListOrdered className={icon} />
        </ToolBtn>
        <div className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-600" />

        <ToolBtn onClick={() => editor.chain().focus().setTextAlign("left").run()} title="Align left">
          <AlignLeft className={icon} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign("center").run()} title="Align center">
          <AlignCenter className={icon} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign("right").run()} title="Align right">
          <AlignRight className={icon} />
        </ToolBtn>
      </div>

      <EditorContent
        editor={editor}
        className={cn(
          "max-h-[480px] overflow-y-auto px-4 py-4 sm:px-6",
          "[&_.ProseMirror]:min-h-[280px] [&_.ProseMirror]:outline-none",
          "[&_.ProseMirror_h2]:text-lg [&_.ProseMirror_h2]:font-bold [&_.ProseMirror_h2]:mt-4 [&_.ProseMirror_h2]:mb-2",
          "[&_.ProseMirror_h3]:text-base [&_.ProseMirror_h3]:font-semibold [&_.ProseMirror_h3]:mt-3 [&_.ProseMirror_h3]:mb-1",
          "[&_.ProseMirror_p]:mb-3 [&_.ProseMirror_p]:leading-relaxed",
          "[&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-5 [&_.ProseMirror_ul]:mb-3",
          "[&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-5 [&_.ProseMirror_ol]:mb-3",
          "[&_.ProseMirror_.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]",
          "[&_.ProseMirror_.is-editor-empty:first-child::before]:text-gray-400",
          "[&_.ProseMirror_.is-editor-empty:first-child::before]:pointer-events-none",
          "[&_.ProseMirror_.is-editor-empty:first-child::before]:float-left",
          "[&_.ProseMirror_.is-editor-empty:first-child::before]:h-0"
        )}
      />
    </div>
  );
}
