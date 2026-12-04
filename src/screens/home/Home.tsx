import { useNavigate } from "react-router-dom";

import Button from "../../components/Button";
import { useI18n } from "../../i18n";
import HomeBG from "./components/HomeBG";
import { ResumeBanner } from "./ResumeBanner";

import "./style.css";

const Home = () => {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <main className="home">
      <HomeBG />
      <h1 className="main-title">SPYFALL</h1>
      <Button
        text={t("home.host")}
        color="#ca3e47"
        onClick={() => navigate("/host")}
      />
      <ResumeBanner />
      <Button
        text={t("home.join")}
        color="#ca3e47"
        onClick={() => navigate("/join")}
      />
    </main>
  );
};

export default Home;
