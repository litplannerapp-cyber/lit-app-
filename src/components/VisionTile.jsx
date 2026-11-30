import { useRef, useState } from "react";
import { T } from "../theme";
import { Ic } from "../icons/Icons";
import { LinkPreview } from "./LinkPreview";
import { VisionList } from "./VisionList";

/* onTagTap(tag): tapping a tag's name filters by it (BoardView / Vision);
   activeTag: the tag currently filtered, shown filled */
export function VisionTile({ item, subtitle, onDelete, onPin, onEdit, onEditTags, onTagTap, activeTag, onTap, isCover, boardColor, dragHandle, onMenu, onUpdateList, autoFocusList }) {
  const [confirm, setConfirm] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const lastTap = useRef(0);
  const tapTimer = useRef(null);
  const canEdit = !!(onEdit && (item.type === "text" || item.type === "link"));

  /* a single tap on the quote/link still does whatever onTap does (e.g.
     opening the "move to another board" sheet) — but a SECOND tap within
     320ms opens editing instead. Since the single-tap action can cover the
     tile (a modal), that action is delayed by the same window so a real
     double-tap has a chance to cancel it, rather than the first tap
     already navigating away before the second tap can land. */
  const handleContentTap = (e) => {
    e.stopPropagation();
    if (!canEdit) { onTap && onTap(); return; }
    const now = Date.now();
    if (now - lastTap.current < 320) {
      e.preventDefault();
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      onEdit();
    } else {
      lastTap.current = now;
      tapTimer.current = setTimeout(() => { onTap && onTap(); }, 320);
    }
  };

  /* tags work the same way for every item type — image, link, or text —
     unlike content editing, which only makes sense for text/link */
  const addTag = (e) => {
    e.stopPropagation();
    const t = tagDraft.trim().replace(/^#/, "").replace(/\s+/g, "-");
    if (t && onEditTags) onEditTags({ tags: [...new Set([...(item.tags || []), t])] });
    setTagDraft(""); setAddingTag(false);
  };
  const removeTag = (e, t) => { e.stopPropagation(); if (onEditTags) onEditTags({ tags: (item.tags || []).filter((x) => x !== t) }); };

  return (
    <div onClick={() => onTap && onTap()}
      style={{ breakInside: "avoid", marginBottom: 12, borderRadius: 18, overflow: "hidden", background: T.card, boxShadow: T.shadowSm, position: "relative" }}>
      {dragHandle && (
        <button ref={dragHandle.setActivatorNodeRef} {...dragHandle.listeners} {...dragHandle.attributes}
          onClick={(e) => e.stopPropagation()}
          aria-label="Reorder or move this item. Press space to pick up, arrow keys to move, space to drop, escape to cancel."
          style={{
            position: "absolute", top: 8, left: 8, zIndex: 1, width: 26, height: 26, borderRadius: 9,
            background: "rgba(253,250,245,.9)", display: "grid", placeItems: "center",
            color: "#5A524C", cursor: dragHandle.isDragging ? "grabbing" : "grab", touchAction: "none",
          }}>
          {Ic.grip("currentColor")}
        </button>
      )}
      {item.type === "image" && <img src={item.content} alt="" style={{ width: "100%", display: "block" }} />}
      {item.type === "text" && (
        <p className="fr" onClick={handleContentTap} onDoubleClick={(e) => { e.stopPropagation(); canEdit && onEdit(); }}
          style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.5, margin: 0, padding: (dragHandle || onDelete || onMenu) ? "46px 16px 16px" : "18px 16px 16px", color: T.ink, cursor: canEdit ? "pointer" : "default", overflowWrap: "break-word" }}>{item.content}</p>
      )}
      {item.type === "list" && (
        <VisionList content={item.content} onChange={onUpdateList} autoFocusAdd={autoFocusList} accent={boardColor || T.coral}
          topPad={(dragHandle || onDelete || onMenu) ? 46 : 16} />
      )}
      {item.type === "link" && (
        <div onClick={handleContentTap} onDoubleClick={(e) => { e.stopPropagation(); e.preventDefault(); canEdit && onEdit(); }}>
          <LinkPreview url={item.content} />
        </div>
      )}
      {subtitle && <div style={{ fontSize: 10.5, color: T.ink3, padding: item.type === "image" ? "10px 14px 0" : "0 14px 4px" }}>{subtitle}</div>}
      {((item.tags || []).length > 0 || onEditTags) && (
        /* breathing room between the content and the tags: an image ends
           flush, so it gets more space than text/link/list, which already
           end with their own padding */
        <div style={{ display: "flex", alignItems: "center", gap: 6, padding: item.type === "image" && !subtitle ? "12px 12px 12px" : "8px 12px 12px", flexWrap: "wrap" }} onClick={(e) => e.stopPropagation()}>
          {(item.tags || []).map((t) => {
            const on = activeTag === t;
            return (
              <span key={t} style={{ display: "inline-flex", alignItems: "center", borderRadius: 100, background: on ? T.coralGrad : T.coralSoft, color: on ? "#fff" : T.coral, boxShadow: on ? "0 4px 12px -4px rgba(255,107,94,.55)" : "none", transition: "box-shadow .2s, color .2s" }}>
                <button onClick={(e) => { e.stopPropagation(); onTagTap && onTagTap(t); }} disabled={!onTagTap}
                  aria-pressed={onTagTap ? on : undefined} aria-label={onTagTap ? (on ? `Show all items (stop filtering by ${t})` : `Show only items tagged ${t}`) : `Tag ${t}`}
                  style={{ fontSize: 11.5, fontWeight: 650, color: "inherit", padding: onEditTags ? "5px 4px 5px 10px" : "5px 10px", cursor: onTagTap ? "pointer" : "default", lineHeight: 1.2 }}>
                  #{t}
                </button>
                {onEditTags && (
                  <button onClick={(e) => removeTag(e, t)} aria-label={`Remove tag ${t}`} style={{ display: "grid", placeItems: "center", width: 22, height: 24, paddingRight: 4, cursor: "pointer", color: "inherit", opacity: 0.65 }}>
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                )}
              </span>
            );
          })}
          {onEditTags && (addingTag ? (
            <input autoFocus value={tagDraft} onChange={(e) => setTagDraft(e.target.value)} enterKeyHint="done"
              onKeyDown={(e) => { if (e.key === "Enter") addTag(e); if (e.key === "Escape") setAddingTag(false); }}
              onBlur={() => { if (!tagDraft.trim()) setAddingTag(false); }}
              placeholder="tag" aria-label="New tag" style={{ width: 76, padding: "5px 10px", borderRadius: 100, border: "none", outline: "none", background: T.bg, fontSize: 11.5, color: T.ink }} />
          ) : (
            <button onClick={(e) => { e.stopPropagation(); setAddingTag(true); }} aria-label="Add tag"
              style={{ fontSize: 11.5, color: T.ink3, fontWeight: 600, padding: "5px 10px", borderRadius: 100, background: T.bg, cursor: "pointer", lineHeight: 1.2 }}>
              + #tag
            </button>
          ))}
        </div>
      )}
      {(onDelete || onMenu) && (
        <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 5 }}>
          {onMenu && (
            <button onClick={(e) => { e.stopPropagation(); onMenu(); }} aria-label="Item options" style={{ width: 26, height: 26, borderRadius: 9, background: "rgba(253,250,245,.9)", display: "grid", placeItems: "center", cursor: "pointer" }}>
              {Ic.more("#5A524C")}
            </button>
          )}
          {item.type === "image" && onPin && (
            <button onClick={(e) => { e.stopPropagation(); onPin(); }} aria-label="Set as board cover" style={{ width: 26, height: 26, borderRadius: 9, background: "rgba(253,250,245,.9)", display: "grid", placeItems: "center", cursor: "pointer" }}>
              {Ic.pin(isCover, isCover ? T.coral : "#5A524C")}
            </button>
          )}
          {confirm ? (
            <button onClick={(e) => { e.stopPropagation(); onDelete(); }} onBlur={() => setConfirm(false)} autoFocus
              style={{ height: 28, padding: "0 11px", borderRadius: 9, background: T.ink, color: T.card, fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}>Delete?</button>
          ) : (
            <button onClick={(e) => { e.stopPropagation(); setConfirm(true); }} aria-label="Delete item" style={{ width: 28, height: 28, borderRadius: 9, background: "rgba(253,250,245,.9)", display: "grid", placeItems: "center", cursor: "pointer" }}>
              {Ic.trash("#5A524C", 15)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
