"use client";

import { useState } from "react";

export function Accordion({ items }: { items: { question: string; answer: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {items.map((item, i) => (
        <div key={item.question} className={open === i ? "acc open" : "acc"}>
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{item.question}</button>
          {/* Answers are admin-authored HTML (or the built-in defaults). */}
          <div className="pn"><div dangerouslySetInnerHTML={{ __html: item.answer }} /></div>
        </div>
      ))}
    </>
  );
}
