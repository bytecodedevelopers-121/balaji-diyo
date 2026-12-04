"use client";

import { useEffect } from "react";

/**
 * The template's pointer behaviour: 3D card tilt (`.tilt`) and the image zoom lightbox (`img[data-zoom]`).
 * Scroll reveal lives in ./Reveal.
 */
export function Effects() {
  useEffect(() => {
    if (!window.matchMedia("(hover:hover)").matches) return;
    let active: HTMLElement | null = null;
    const reset = () => {
      if (!active) return;
      active.style.transform = "";
      active.style.transition = "transform .5s";
      active = null;
    };
    const move = (event: MouseEvent) => {
      const el = (event.target as Element).closest<HTMLElement>(".tpl .tilt");
      if (el !== active) reset();
      if (!el) return;
      active = el;
      const r = el.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width - 0.5;
      const y = (event.clientY - r.top) / r.height - 0.5;
      el.style.transition = "transform .08s";
      el.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateZ(8px)`;
    };
    document.addEventListener("mousemove", move);
    return () => {
      document.removeEventListener("mousemove", move);
      reset();
    };
  }, []);

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const img = (event.target as Element).closest<HTMLImageElement>(".tpl img[data-zoom]");
      if (!img) return;
      event.preventDefault();
      const box = document.createElement("div");
      box.className = "lb";
      const close = () => {
        box.remove();
        document.removeEventListener("keydown", onKey);
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") close();
      };
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: "×" });
      button.setAttribute("aria-label", "Close");
      box.append(button, Object.assign(document.createElement("img"), { src: img.dataset.zoom, alt: img.alt }));
      box.onclick = close;
      document.addEventListener("keydown", onKey);
      (document.querySelector(".tpl") ?? document.body).appendChild(box);
    };
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);

  return null;
}
