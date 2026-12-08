"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { newRoomId } from "@/lib/board/room";

/** /board/new → a fresh board with a random, unguessable id. */
export default function NewBoardPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/board/${newRoomId()}`);
  }, [router]);
  return <p className="grid min-h-screen place-items-center text-sm text-slate-400">Opening a new board…</p>;
}
