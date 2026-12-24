import { Radar } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { api } from "./api";
import Layout from "./components/Layout";
import { Button, Empty, Failed, Spinner } from "./components/ui";
import Detail from "./pages/Detail";
import Favorites from "./pages/Favorites";
import History from "./pages/History";
import Home from "./pages/Home";
import List from "./pages/List";
import Ready from "./pages/Ready";

const Stats = lazy(() => import("./pages/Stats")), Notifications = lazy(() => import("./pages/Notifications")), Sources = lazy(() => import("./pages/Sources")), Settings = lazy(() => import("./pages/Settings"));
const wait = <div className="grid h-dvh place-items-center"><Spinner /></div>;

function Login() {
  const [token, set] = useState(""), m = useMutation({ mutationFn: () => api("/auth/login", "POST", { token }), onSuccess: () => location.reload() });
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-5">
      <Radar size={36} className="text-violet" aria-hidden /><h1 className="text-3xl font-semibold tracking-tight">Giveaway Hunter</h1><p className="text-soft">Введите ADMIN_TOKEN из файла .env на сервере.</p>
      <input type="password" autoComplete="current-password" value={token} onChange={(e) => set(e.target.value)} aria-label="Токен" required className="min-h-12 rounded-xl border border-line bg-panel px-4" />
      {m.error && <p role="alert" className="text-bad">{m.error.message}</p>}<Button type="submit" kind="primary" disabled={m.isPending}>Войти</Button>
    </form>
  );
}
export default function App() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ authenticated: boolean }>("/auth/me"), staleTime: Infinity });
  useEffect(() => { const f = () => { if (me.data?.authenticated) me.refetch(); }; window.addEventListener("gh:unauthorized", f); return () => window.removeEventListener("gh:unauthorized", f); }, [me]);
  if (me.error) return <div className="mx-auto max-w-md p-6 pt-32"><Failed error={me.error} retry={() => me.refetch()} /></div>;
  if (!me.data) return wait;
  if (!me.data.authenticated) return <Login />;
  return (
    <Suspense fallback={wait}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="giveaways" element={<List key="all" title="Конкурсы" sub="По умолчанию показаны те, где ещё можно успеть." />} />
          <Route path="ready" element={<Ready />} />
          <Route path="stars" element={<List key="stars" title="Telegram Stars" sub="Конкурсы, где среди призов есть звёзды." fixed={{ prize: "stars" }} lockPrize />} />
          <Route path="nft" element={<List key="nft" title="NFT Gifts" sub="Коллекционные подарки Telegram и другие NFT." fixed={{ prize: "nft" }} lockPrize />} />
          <Route path="giveaways/:id" element={<Detail />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="history" element={<History />} />
          <Route path="stats" element={<Stats />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="sources" element={<Sources />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Empty title="Такой страницы нет" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
