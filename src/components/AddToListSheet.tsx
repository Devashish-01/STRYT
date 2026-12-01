import { useState } from "react";
import { Check, Plus, ListPlus } from "@/components/Icons";
import { useApp } from "@/store";
import type { BookmarkTarget } from "@/types";

const emojis = ["🌟", "🍽️", "🚨", "🧸", "💎", "🎁", "🏠", "💇", "🛍️", "❤️"];

export default function AddToListSheet({
  type,
  id,
  onClose,
}: {
  type: BookmarkTarget;
  id: string;
  onClose: () => void;
}) {
  const { lists, addToList, createList, showToast } = useApp();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newListId, setNewListId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🌟");

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="row gap-8" style={{ marginBottom: 14 }}>
          <ListPlus size={20} color="var(--brand-700)" />
          <h3 className="bold h2">Save to a list</h3>
        </div>

        <div className="col gap-8">
          {lists.map((l) => {
            const has = l.items.some((it) => it.type === type && it.id === id);
            return (
              <button
                key={l.id}
                className="card row gap-12"
                style={{ padding: 13, textAlign: "left", border: has ? "1.5px solid var(--brand-400)" : "1px solid var(--line)" }}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    if (has || await addToList(l.id, type, id)) onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <span style={{ fontSize: 24 }}>{l.emoji}</span>
                <div className="grow">
                  <div className="semi small">{l.name}</div>
                  <div className="tiny muted">{l.items.length} saved {l.shared && "• shared"}</div>
                </div>
                {has ? <Check size={20} color="var(--green-500)" /> : <Plus size={20} color="var(--ink-400)" />}
              </button>
            );
          })}
        </div>

        {!creating ? (
          <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => setCreating(true)}>
            <Plus size={18} /> New list
          </button>
        ) : (
          <div className="card" style={{ marginTop: 12 }}>
            <div className="row gap-8" style={{ overflowX: "auto", marginBottom: 10 }}>
              {emojis.map((e) => (
                <button
                  key={e}
                  aria-label={`Icon ${e}`}
                  aria-pressed={emoji === e}
                  onClick={() => setEmoji(e)}
                  style={{
                    fontSize: 22, opacity: emoji === e ? 1 : 0.4, transform: emoji === e ? "scale(1.2)" : "scale(1)",
                    minWidth: 44, minHeight: 44, background: "none", border: "none", borderRadius: 12, cursor: "pointer",
                  }}
                >
                  {e}
                </button>
              ))}
            </div>
            <input className="input" placeholder="List name (e.g. Weekend plans)" value={name} disabled={!!newListId} onChange={(e) => setName(e.target.value)} autoFocus />
            <button
              className="btn btn-primary btn-block"
              style={{ marginTop: 10 }}
              disabled={busy || (!newListId && name.trim().length < 2)}
              onClick={async () => {
                setBusy(true);
                try {
                  const listId = newListId ?? await createList(name.trim(), emoji);
                  setNewListId(listId);
                  if (await addToList(listId, type, id)) onClose();
                } catch {
                  showToast("Couldn’t create the list. Try again.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Create & save
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
