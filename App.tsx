import { ActivityIndicator } from 'react-native';
import { Screen } from './src/components/ui';
import { useSession } from './src/hooks/useSession';
import { Entry } from './src/screens/Entry';
import { RoomScreen } from './src/screens/RoomScreen';
export default function App() {
  const state = useSession();
  if (!state.ready)
    return (
      <Screen>
        <ActivityIndicator />
      </Screen>
    );
  return state.session ? (
    <RoomScreen session={state.session} exit={state.exit} />
  ) : (
    <Entry {...state} />
  );
}
