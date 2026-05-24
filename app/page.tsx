"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Post = {
  id: string;
  text: string;
  name: string;
  created_at: string;
  device_id: string;
  reaction_count: number;
  reacted: boolean;
};

export default function Home() {
  const [text, setText] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [hour, setHour] = useState<number | null>(null);

  const deviceId =
    typeof window !== "undefined"
      ? localStorage.getItem("device_id") ||
        (() => {
          const id = crypto.randomUUID();
          localStorage.setItem("device_id", id);
          return id;
        })()
      : "";

  const anonymousName =
    typeof window !== "undefined"
      ? localStorage.getItem("anonymous_name") ||
        (() => {
          const names = [
            "深夜の猫",
            "03:17",
            "眠れない人",
            "ノイズ",
            "透明",
            "誰でもない",
            "雨粒",
            "午前3時",
          ];

          const random =
            names[Math.floor(Math.random() * names.length)];

          localStorage.setItem("anonymous_name", random);

          return random;
        })()
      : "";

  useEffect(() => {
    setHour(new Date().getHours());

    fetchPosts();

    const channel = supabase
      .channel("posts")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "posts",
        },
        () => {
          fetchPosts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchPosts() {
    const { data, error } = await supabase
      .from("posts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      return;
    }

    const mapped = await Promise.all(
      (data || []).map(async (post) => {
        const { count } = await supabase
          .from("reactions")
          .select("*", { count: "exact", head: true })
          .eq("post_id", post.id);

        const { data: reactedData } = await supabase
          .from("reactions")
          .select("*")
          .eq("post_id", post.id)
          .eq("device_id", deviceId);

        return {
          ...post,
          reaction_count: count || 0,
          reacted: reactedData && reactedData.length > 0,
        };
      })
    );

    setPosts(mapped);
  }

  async function createPost() {
    if (!text.trim()) return;

    const expires = new Date();
    expires.setHours(6, 0, 0, 0);
    if(new Date() > expires){
      expires.setDate(expires.getDate() + 1); // Set expiration to 8 AM next day
    }

    const { error } = await supabase.from("posts").insert([
      {
        text,
        name: anonymousName,
        device_id: deviceId,
        expires_at: expires.toISOString(),
      },
    ]);

    if (error) {
      console.error(error);
      return;
    }

    setText("");

    fetchPosts();
  }

  async function toggleReaction(post: Post) {
    if (post.reacted) {
      await supabase
        .from("reactions")
        .delete()
        .eq("post_id", post.id)
        .eq("device_id", deviceId);
    } else {
      await supabase.from("reactions").insert([
        {
          post_id: post.id,
          device_id: deviceId,
        },
      ]);
    }

    fetchPosts();
  }

  async function deletePost(postId: string) {
    const ok = confirm("投稿を削除しますか？");

    if (!ok) return;

    await supabase
      .from("reactions")
      .delete()
      .eq("post_id", postId);

    await supabase
      .from("posts")
      .delete()
      .eq("id", postId);

    fetchPosts();
  }

  async function deleteAll() {
    const ok = confirm("本当に全部削除しますか？");

    if (!ok) return;

    await supabase.from("reactions").delete().neq("id", "");

    await supabase.from("posts").delete().neq("id", "");

    fetchPosts();
  }

  if (hour === null) return null;

  const isOpen = hour === 6 || hour === 7;

  if (!isOpen) {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center px-6">
        <div className="text-center">
          <p className="text-sm text-zinc-500 mb-4">
            現在時刻 {new Date().toLocaleTimeString()}
          </p>

          <h1 className="text-5xl font-bold mb-4">
            まだ開きません
          </h1>

          <p className="text-zinc-400">
            3AM LOG は午前3時だけ開くSNSです。
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white px-4 py-10">
      <div className="max-w-2xl mx-auto">
        <header className="mb-10">
          <p className="text-sm text-zinc-500 mb-3">
            現在時刻 {new Date().toLocaleTimeString()}
          </p>

          <h1 className="text-6xl font-bold tracking-tight mb-4">
            3AM LOG
          </h1>

          <p className="text-zinc-400">
            深夜の思考を記録してください。
          </p>
        </header>

        <section className="border border-zinc-800 rounded-3xl p-6 mb-10 backdrop-blur-sm">
          <textarea
            id="post"
            name="post"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={140}
            placeholder="いま頭の中にあることを書く..."
            className="
            w-full
            h-40
            bg-black/60
            border
            border-zinc-800
            rounded-2xl
            p-4
            resize-none
            outline-none
            text-zinc-100
            backdrop-blur-xl
            focus:border-zinc-500
            transition
            "
          />

          <div className="flex items-center justify-between mt-4">
            <span className="text-zinc-500 text-sm">
              {text.length}/140
            </span>

            <button
              onClick={createPost}
              className="bg-white text-black px-6 py-3 rounded-full font-semibold hover:opacity-80 transition"
            >
              記録する
            </button>
          </div>
        </section>

        <div className="flex justify-between items-center mb-6">
          <h2 className="text-zinc-500 text-sm">
            深夜記録一覧
          </h2>

          <button
            onClick={deleteAll}
            className="text-red-500 text-sm hover:opacity-70"
          >
            全削除
          </button>
        </div>

        <div className="space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              className="border border-zinc-800
              rounded-3xl
              p-5
              bg-zinc-950/40
              backdrop-blur-xl
              shadow-[0_0_40px_rgba(255,255,255,0.03)]
              hover:border-zinc-700
              transition
              duration-500"
              >
              <div className="flex justify-between items-start mb-3">
                <div>
                  <p className="text-sm text-zinc-500">
                    {post.name}
                  </p>

                  <p className="text-xs text-zinc-700">
                    {new Date(
                      post.created_at
                    ).toLocaleString()}
                  </p>
                </div>

                {post.device_id === deviceId && (
                  <button
                    onClick={() => deletePost(post.id)}
                    className="text-red-500 text-xs"
                  >
                    削除
                  </button>
                )}
              </div>

              <p className="text-zinc-100 whitespace-pre-wrap leading-relaxed mb-5">
                {post.text}
              </p>

              <button
                onClick={() => toggleReaction(post)}
                className={`text-sm transition duration-300 hover:scale-110 ${
                  post.reacted
                    ? "text-white"
                    : "text-zinc-500"
                }`}
              >
                共鳴 {post.reaction_count}
              </button>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}