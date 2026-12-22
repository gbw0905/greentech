import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { ArrowUp, ImagePlus, Leaf, Newspaper, Plane, Scale, Square, X } from "lucide-react";
import type { StickToBottomContext } from "use-stick-to-bottom";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputButton,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolPart,
} from "@/components/ai-elements/tool";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { fitImages, MAX_IMAGES, prepareImage } from "../images";
import { plainMath } from "../plain-math";
import { FREE_QUESTIONS } from "../questions";
import { useQuestionLimit } from "../hooks/useQuestionLimit";
import assistantMark from "@/assets/logo-mark.webp";
import "./AssistantGate.css";

const SUGGESTIONS = [
  "What does Indonesia's biodiesel mandate require in 2026?",
  "Latest EU renewable fuel policy updates",
  "Which countries have SAF mandates in force?",
  "Who are the largest ethanol producers we track?",
];

const DOCK_SUGGESTIONS = [
  { icon: Leaf, text: "What is carbon intensity?" },
  { icon: Scale, text: "How does California's LCFS work?" },
  { icon: Newspaper, text: "Latest EU renewable fuel policy updates" },
  { icon: Plane, text: "Which countries have SAF mandates in force?" },
];

/** Cookies are sent automatically — no custom fetch needed. */
const transport = new DefaultChatTransport({
  api: "/api/chat",
  credentials: "same-origin",
});
/** The sidebar's chat has no thread, so the server does not save it or its images. */
const dockTransport = new DefaultChatTransport({
  api: "/api/chat",
  credentials: "same-origin",
  prepareSendMessagesRequest: ({ messages }) => ({
    body: { messages: fitImages(messages.slice(-30)) },
  }),
});

const hasText = (message: UIMessage | undefined) =>
  message?.role === "assistant" &&
  message.parts.some((part) => part.type === "text" && part.text.trim() !== "");

export function AssistantChat({
  threadId,
  initialMessages,
  onActivity,
  compact,
}: {
  /** Thread the transcript is saved to; null means an unsaved session. */
  threadId: string | null;
  initialMessages: UIMessage[];
  onActivity?: () => void;
  /** The sidebar on every page: narrower, unsaved, and takes images. */
  compact?: boolean;
}) {
  const guestSessionId = useRef(crypto.randomUUID()).current;
  const chatId = threadId ?? guestSessionId;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<StickToBottomContext>(null);

  const limit = useQuestionLimit();
  const { messages, sendMessage, status, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport: compact ? dockTransport : transport,
    onFinish: () => onActivity?.(),
    onError: () => limit.giveBack(),
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    inputRef.current?.focus();
  }, [chatId]);

  const send = useCallback(
    (text: string, files: FileUIPart[] = []) => {
      const value = text.trim();
      if ((!value && !files.length) || busy || !limit.take()) return;
      void sendMessage(value ? { text: value, files } : { files });
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        void scroll.current?.scrollToBottom();
      });
    },
    [busy, sendMessage, limit],
  );

  const [images, setImages] = useState<(FileUIPart & { id: string })[]>([]);
  const [imageProblem, setImageProblem] = useState("");
  const [preparing, setPreparing] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  async function addImages(files: File[]) {
    if (!files.length || preparing) return;
    setImageProblem("");
    setPreparing(true);
    const room = MAX_IMAGES - images.length;
    try {
      const pictures = files.filter((file) => file.type.startsWith("image/"));
      if (pictures.length < files.length) setImageProblem("Only images can be added here.");
      if (pictures.length > room)
        setImageProblem(`You can send up to ${MAX_IMAGES} images at a time.`);
      const added = await Promise.all(pictures.slice(0, room).map(prepareImage));
      setImages((current) => [
        ...current,
        ...added.map((image) => ({ ...image, id: crypto.randomUUID() })),
      ]);
    } catch (problem) {
      setImageProblem(problem instanceof Error ? problem.message : "This image cannot be added.");
    } finally {
      setPreparing(false);
      inputRef.current?.focus();
    }
  }

  const errorMessage = useMemo(() => {
    if (!error) return null;
    const raw = error.message || "";
    if (raw.includes("429") || raw.toLowerCase().includes("too many"))
      return "Too many questions in a short time. Please wait a minute and try again.";
    return "The assistant could not answer right now. Please try again.";
  }, [error]);

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onDragOver={compact ? (event) => event.preventDefault() : undefined}
      onDropCapture={
        compact
          ? (event) => {
              event.preventDefault();
              event.stopPropagation(); // The form would take the file at full size.
              void addImages([...event.dataTransfer.files]);
            }
          : undefined
      }
    >
      <Conversation className="min-h-0 flex-1" contextRef={scroll}>
        <ConversationContent className={compact ? "gap-5 px-4 pt-2 pb-4" : undefined}>
          {messages.length === 0 && compact ? (
            <div className="chat-dock-start">
              <div>
                <p>How can I help?</p>
                <p>
                  Ask about carbon intensity, fuel programs, mandates or markets. You can add images
                  too.
                </p>
              </div>
              {limit.signedOut || limit.left === 0 ? null : (
                <ul>
                  {DOCK_SUGGESTIONS.map(({ icon: Icon, text }) => (
                    <li key={text}>
                      <button type="button" onClick={() => send(text)}>
                        <Icon size={19} aria-hidden="true" /> {text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : messages.length === 0 ? (
            <ConversationEmptyState
              icon={
                <img
                  src={assistantMark}
                  alt=""
                  width={48}
                  height={48}
                  className="size-12 rounded-md object-contain"
                />
              }
              title="Watch Assistant"
              description="Ask about biofuel mandates, policy updates, producers or markets — answers cite the pages they come from."
            >
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs font-medium hover:border-primary hover:text-primary"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </ConversationEmptyState>
          ) : null}

          {messages.map((message) => (
            <Message from={message.role} key={message.id}>
              <MessageContent>
                {message.parts.map((part, i) => {
                  if (part.type === "text")
                    return (
                      <MessageResponse key={i}>
                        {compact
                          ? // The server's instructions still use the assistant's earlier name.
                            plainMath(part.text).replaceAll("Watch Assistant", "CIVanta Assistant")
                          : plainMath(part.text)}
                      </MessageResponse>
                    );
                  if (part.type === "file" && part.url.startsWith("data:image/"))
                    return (
                      <img
                        key={i}
                        src={part.url}
                        alt={part.filename ?? "Image"}
                        className="max-h-56 w-auto max-w-full rounded-md object-contain"
                      />
                    );
                  if (compact) return null;
                  if (part.type.startsWith("tool-") || part.type === "dynamic-tool") {
                    const toolPart = part as ToolPart;
                    return (
                      <Tool defaultOpen={false} key={i}>
                        <ToolHeader
                          {...({
                            type: toolPart.type,
                            state: toolPart.state,
                            ...("toolName" in toolPart ? { toolName: toolPart.toolName } : {}),
                          } as React.ComponentProps<typeof ToolHeader>)}
                        />
                        <ToolContent>
                          <ToolInput input={"input" in toolPart ? toolPart.input : undefined} />
                          <ToolOutput
                            errorText={"errorText" in toolPart ? toolPart.errorText : undefined}
                            output={"output" in toolPart ? toolPart.output : undefined}
                          />
                        </ToolContent>
                      </Tool>
                    );
                  }
                  return null;
                })}
              </MessageContent>
            </Message>
          ))}

          {status === "submitted" ||
          (compact && status === "streaming" && !hasText(messages.at(-1))) ? (
            <Shimmer className="px-1 text-sm">
              {compact ? "Thinking…" : "Checking the policy and market data…"}
            </Shimmer>
          ) : null}

          {errorMessage ? (
            <p className="text-sm font-semibold text-destructive">{errorMessage}</p>
          ) : null}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {limit.signedOut || (limit.left === 0 && !busy) ? (
        <div className="assistant-gate" role="status">
          <strong>
            {limit.signedOut
              ? "Sign in to ask a question"
              : `You have used today's ${FREE_QUESTIONS} questions`}
          </strong>
          <p>
            {limit.signedOut
              ? `A free account gives you ${FREE_QUESTIONS} questions a day.`
              : "Come back tomorrow, or get Pro to keep asking."}
          </p>
          <div>
            {limit.signedOut ? (
              <>
                <Link to="/auth">Sign in</Link>
                <Link to="/auth" search={{ mode: "signup" }} className="secondary">
                  Create account
                </Link>
              </>
            ) : (
              <Link to="/pricing">Get Pro</Link>
            )}
          </div>
        </div>
      ) : (
        <div className={compact ? "chat-dock-composer" : "border-t border-border p-3"}>
          <PromptInput
            onSubmit={(message, event) => {
              event.preventDefault();
              const text = message.text ?? "";
              if (!text.trim() && !images.length) return;
              send(
                text,
                images.map(({ id: _id, ...image }) => image),
              );
              setImages([]);
              setImageProblem("");
              event.currentTarget.reset();
            }}
          >
            {images.length > 0 && (
              <PromptInputHeader className="gap-2">
                {images.map((image) => (
                  <span key={image.id} className="relative">
                    <img
                      src={image.url}
                      alt={image.filename ?? "Image"}
                      className="size-16 rounded-md border border-border object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${image.filename ?? "image"}`}
                      onClick={() => setImages((all) => all.filter(({ id }) => id !== image.id))}
                      className="absolute -top-1.5 -right-1.5 grid size-6 cursor-pointer place-items-center rounded-full bg-foreground text-background"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </PromptInputHeader>
            )}
            <PromptInputTextarea
              ref={inputRef}
              placeholder={
                compact
                  ? "Ask CIVanta Assistant"
                  : "Ask about a mandate, country, producer or market…"
              }
              {...(compact && {
                "aria-label": "Ask CIVanta Assistant",
                maxLength: 8000,
                onKeyDown: (event: React.KeyboardEvent) => {
                  // Keeps what was typed while an answer is still coming.
                  if (busy && event.key === "Enter" && !event.shiftKey) event.preventDefault();
                },
                onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
                  const files = [...event.clipboardData.files];
                  if (!files.length) return;
                  event.preventDefault();
                  void addImages(files);
                },
              })}
            />
            <PromptInputFooter className={compact ? undefined : "justify-end"}>
              {compact && (
                <>
                  <input
                    ref={imageInput}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    aria-label="Choose images"
                    onChange={(event) => {
                      void addImages([...(event.target.files ?? [])]);
                      event.target.value = "";
                    }}
                  />
                  <PromptInputButton
                    size="sm"
                    data-add-image
                    disabled={preparing || images.length >= MAX_IMAGES}
                    onClick={() => imageInput.current?.click()}
                  >
                    <ImagePlus className="size-5" aria-hidden="true" /> Add image
                  </PromptInputButton>
                </>
              )}
              {compact ? (
                <PromptInputSubmit
                  data-send
                  status={status}
                  onStop={() => void stop()}
                  disabled={preparing || limit.loading}
                  aria-label={busy ? "Stop" : "Send"}
                >
                  {busy ? (
                    <Square className="size-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <ArrowUp className="size-5" aria-hidden="true" />
                  )}
                </PromptInputSubmit>
              ) : (
                <PromptInputSubmit status={status} disabled={busy} />
              )}
            </PromptInputFooter>
          </PromptInput>
          {imageProblem && (
            <p role="alert" className="mt-2 text-[0.875rem] font-semibold text-destructive">
              {imageProblem}
            </p>
          )}
          {limit.left !== null && (
            <p className="assistant-left" role="status">
              {limit.left} of {FREE_QUESTIONS} questions left today.{" "}
              <Link to="/pricing">Get Pro</Link>
            </p>
          )}
          <p className="mt-2 text-[0.875rem] text-muted-foreground">
            {compact
              ? "Your messages and images go to an outside AI service. Answers can be wrong, so check important ones."
              : "AI-generated answers can be wrong. Verify against primary legislation and official sources before compliance decisions."}
          </p>
        </div>
      )}
    </div>
  );
}
