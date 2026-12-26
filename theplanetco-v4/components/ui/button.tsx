import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Magnetic } from "@/components/animations/magnetic";

type Variant = "primary" | "glass" | "ink" | "outline-light";
type Size = "sm" | "md" | "lg";

const variantClass: Record<Variant, string> = {
  primary: "btn-primary",
  glass: "btn-glass",
  ink: "btn-ink",
  "outline-light": "btn-outline-light",
};

const sizeClass: Record<Size, string> = {
  sm: "text-[0.8125rem] px-4 py-2",
  md: "px-6 py-3",
  lg: "px-7 py-3.5 text-[1rem]",
};

interface BaseProps {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  /** Circled arrow, per the V3 pill-CTA pattern. */
  withArrow?: boolean;
  /** Magnetic attraction — omit inside dense UI like filter rows. */
  magnetic?: boolean;
  className?: string;
}

type ButtonAsLink = BaseProps & {
  href: string;
} & Omit<ComponentPropsWithoutRef<"a">, keyof BaseProps | "href">;

type ButtonAsButton = BaseProps & {
  href?: undefined;
} & Omit<ComponentPropsWithoutRef<"button">, keyof BaseProps>;

export type ButtonProps = ButtonAsLink | ButtonAsButton;

export function Button({
  children,
  variant = "primary",
  size = "md",
  withArrow = false,
  magnetic = true,
  className,
  ...props
}: ButtonProps) {
  const classes = cn("btn", variantClass[variant], sizeClass[size], className);

  const inner = (
    <>
      <span>{children}</span>
      {withArrow && (
        <span className="btn-arrow" aria-hidden="true">
          <ArrowUpRight size={13} strokeWidth={2} />
        </span>
      )}
    </>
  );

  const element =
    "href" in props && props.href !== undefined ? (
      <Link
        href={props.href}
        className={classes}
        {...(props as Omit<ButtonAsLink, keyof BaseProps | "href">)}
      >
        {inner}
      </Link>
    ) : (
      <button
        className={classes}
        {...(props as Omit<ButtonAsButton, keyof BaseProps>)}
      >
        {inner}
      </button>
    );

  return magnetic ? <Magnetic>{element}</Magnetic> : element;
}
