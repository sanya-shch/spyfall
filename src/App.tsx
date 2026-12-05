import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";

import { LanguageSwitch } from "./components/LanguageSwitch";
import Loader from "./components/Loader";
import { SoundToggle } from "./components/SoundToggle";
import Home from "./screens/home/Home";

const HostScreen = lazy(() => import("./screens/host/HostScreen"));
const JoinScreen = lazy(() => import("./screens/join/JoinScreen"));
const RoomScreen = lazy(() => import("./screens/room/RoomScreen"));
const NotFound = lazy(() => import("./screens/not-found/NotFound"));

const App = () => (
  <Suspense fallback={<Loader delay={500} />}>
    <LanguageSwitch />
    <SoundToggle />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/host" element={<HostScreen />} />
      <Route path="/join" element={<JoinScreen />} />
      <Route path="/join/:roomId" element={<JoinScreen />} />
      <Route path="/room" element={<RoomScreen />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);

export default App;
