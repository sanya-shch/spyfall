import { Navigate, useNavigate } from "react-router-dom";

import { useActiveSession } from "../../app/session-context";
import { Room } from "./Room";

/** Route wrapper: no live session (e.g. after a page reload) means go home. */
const RoomScreen = () => {
  const { active, end } = useActiveSession();
  const navigate = useNavigate();

  if (!active) return <Navigate to="/" replace />;

  const leave = () => {
    active.session.send({ type: "leave" });
    void end().then(() => navigate("/", { replace: true }));
  };

  return <Room active={active} onLeave={leave} />;
};

export default RoomScreen;
