"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./components";

export const accountSections = [
  ["/app/profile", "person", "Hồ sơ"],
  ["/app/settings", "lock", "Tài khoản"],
] as const;

export function AccountMenu({ name }: { name: string }) {
  const pathname = usePathname();
  const [mode, setMode] = useState<"closed" | "hover" | "open">("closed");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const expanded = mode !== "closed";

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setMode("closed");
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [expanded]);

  return (
    <div
      ref={container}
      className="account-menu"
      onPointerEnter={event => {
        if (event.pointerType === "mouse") {
          setMode(previous => (previous === "open" ? "open" : "hover"));
        }
      }}
      onPointerLeave={event => {
        if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
          setMode(previous => (previous === "hover" ? "closed" : previous));
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMode("closed");
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && expanded) {
          setMode("closed");
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="account"
        aria-label={`Tài khoản của ${name}`}
        aria-expanded={expanded}
        aria-controls="account-navigation"
        onClick={() => setMode(previous => (previous === "open" ? "closed" : "open"))}
      >
        <span className="avatar" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <strong>{name}</strong>
        <Icon name="chevron_right" />
      </button>
      <nav id="account-navigation" className="account-dropdown" aria-label="Menu tài khoản" hidden={!expanded}>
        {accountSections.map(([href, icon, label]) => (
          <Link
            key={href}
            href={href}
            className="nav-item"
            aria-current={pathname === href ? "page" : undefined}
            onClick={() => setMode("closed")}
          >
            <Icon name={icon} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
