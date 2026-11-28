import { lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";

import Button from "../../components/Button";
import { useMediaQuery } from "../../app/hooks";

import "./style.css";

const HomeBG = lazy(() => import("./components/HomeBG"));

const Home = () => {
  const navigate = useNavigate();
  const isWide = useMediaQuery("(min-width: 768px)");

  return (
    <section className="home">
      <h1 className="main-title">SPYFALL</h1>
      <Button
        text="HOST GAME"
        color="#ca3e47"
        onClick={() => navigate("/host")}
      />
      <Button
        text="JOIN GAME"
        color="#ca3e47"
        onClick={() => navigate("/join")}
      />
      {isWide && (
        <Suspense>
          <HomeBG />
        </Suspense>
      )}
    </section>
  );
};

export default Home;
