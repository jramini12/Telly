"use client";
import dynamic from "next/dynamic";

const Phone = dynamic(() => import("@/components/phone/Phone"), { ssr: false });

export default function Page() {
  return <Phone />;
}
