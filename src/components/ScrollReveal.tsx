import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotionNow } from '../shared/motion';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'up' | 'fade' | 'image';
  as?: 'div' | 'section' | 'article' | 'footer';
  id?: string;
  'aria-label'?: string;
}

/**
 * Lightweight IntersectionObserver scroll-reveal wrapper.
 * Animates once when first entering the viewport, falls back immediately to visible
 * if IntersectionObserver is unsupported or prefers-reduced-motion is enabled.
 */
export function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
  variant = 'up',
  as = 'div',
  id,
  'aria-label': ariaLabel,
}: ScrollRevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (prefersReducedMotionNow()) return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  const [settled, setSettled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (prefersReducedMotionNow()) return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  useEffect(() => {
    if (!visible || settled) return;
    const timer = window.setTimeout(() => {
      setSettled(true);
    }, delayMs + 720);
    return () => window.clearTimeout(timer);
  }, [visible, settled, delayMs]);

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }

    // Check immediately if already in or above the viewport on mount
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.04,
        rootMargin: '0px 0px -16px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  const variantClass =
    variant === 'image'
      ? 'sahara-reveal-image'
      : variant === 'fade'
      ? 'sahara-reveal-fade'
      : 'sahara-reveal-up';

  const Tag = as;

  return (
    <Tag
      ref={ref as React.RefObject<never>}
      id={id}
      aria-label={ariaLabel}
      data-revealed={visible ? 'true' : 'false'}
      style={!settled && delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`${variantClass} ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </Tag>
  );
}
