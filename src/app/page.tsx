import { isLoggedIn } from "@/lib/auth";
import TonelaxApp from "./tonelax-app";

export default async function Home() {
  const loggedIn = await isLoggedIn();
  return <TonelaxApp initialLoggedIn={loggedIn} />;
}
