import { useEffect } from "react";

const isTextField = (el) =>
  !!el && (el.isContentEditable ||
    el.tagName === "TEXTAREA" ||
    (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file|image|hidden)$/i.test(el.type)));

/* On phones the on-screen keyboard used to throw the layout off:
   - the bottom Dock (position: fixed) rode up on top of the keyboard and
     covered the field being typed in, because the native app now resizes
     the web view to the space above the keyboard;
   - fields under 16px made iOS zoom in on focus and stay zoomed (fixed by
     maximum-scale=1 in app/index.html).

   While a text field has focus on a touch device, body gets the
   `kb-open` class and CSS hides the floating bars (.hide-on-kb). */
export function useKeyboardLayout() {
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;
    let closeTimer;

    const onFocusIn = (e) => {
      if (!isTextField(e.target)) return;
      clearTimeout(closeTimer);
      document.body.classList.add("kb-open");
    };

    const onFocusOut = () => {
      clearTimeout(closeTimer);
      /* focus often hops straight to another field (next input, list item);
         wait a beat so the bars don't flash in and out between fields */
      closeTimer = setTimeout(() => {
        if (isTextField(document.activeElement)) return;
        document.body.classList.remove("kb-open");
      }, 120);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      clearTimeout(closeTimer);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.body.classList.remove("kb-open");
    };
  }, []);
}
