"use client";
import dynamic from "next/dynamic";

const Tv = dynamic(() => import("@/components/tv/Tv"), { ssr: false });

export default function Page() {
  return <Tv />;
}
