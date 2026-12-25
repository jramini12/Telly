const RTL = /[\u0590-\u08ff]/;

/** A player's name, set correctly when it's in Persian or Arabic. */
export function Name({ children }: { children: string }) {
  return <bdi translate="no" lang={RTL.test(children) ? "fa" : undefined}>{children}</bdi>;
}
