import { useState } from 'react';
import { Platform, Share, View, Text } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { styles } from '../theme/styles';
import { SecondaryButton, TextButton } from './ui';
export function Invite({ code }: { code: string }) {
  const [show, setShow] = useState(false);
  const [label, setLabel] = useState('Share invite link');
  const base =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin
      : 'https://undercover-otter.web.app';
  const url = base + '/?room=' + code;
  async function share() {
    try {
      if (Platform.OS !== 'web') await Share.share({ message: url });
      else if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setLabel('Link copied');
      }
    } catch {
      setShow(true);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <SecondaryButton label={label} onPress={share} />
      <TextButton label={show ? 'Hide QR code' : 'Show QR code'} onPress={() => setShow(!show)} />
      {show ? (
        <View style={{ alignItems: 'center', gap: 10 }}>
          <QRCode value={url} size={184} quietZone={16} />
          <Text selectable style={styles.smallMuted}>
            {url}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
