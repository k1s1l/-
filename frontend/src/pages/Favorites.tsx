import { useState } from "react";
import { Link } from "react-router-dom";
import { btn, Empty, Title } from "../components/ui";
import { Results } from "./List";

export default function Favorites() {
  const [page, setPage] = useState(1);
  return (
    <>
      <Title sub="Сохранённые конкурсы перепроверяются чаще остальных. Бот пришлёт напоминание, если условия изменятся или появятся итоги.">Избранное</Title>
      <Results query={`favorites=true&sort=newest&page=${page}`} onPage={setPage} empty={<Empty title="Вы ещё ничего не сохранили"><p>Нажмите сердечко на карточке, и конкурс останется здесь даже после завершения.</p><Link to="/giveaways" className={`${btn("primary")} mt-5`}>Смотреть конкурсы</Link></Empty>} />
    </>
  );
}
