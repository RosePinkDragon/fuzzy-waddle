/** Adventure: the all-category run (`run:adventure:adventure`). The key is the slot, never the theme. */
import { RunScreen } from '@/screens/RunScreen';

export default function AdventureRoute() {
  return <RunScreen key="adventure:adventure" scope="adventure" mode="adventure" />;
}
