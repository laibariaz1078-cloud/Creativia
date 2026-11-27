
import React from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';

export default function AccountDeletionScreen({ navigation }) {
  const confirmDeletion = () => Alert.alert(
    'Account Deletion',
    'Are you sure you want to request account deletion? This action is not available automatically yet.',
    [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Confirm',
        style: 'destructive',
        onPress: () => Alert.alert(
          'Request Not Submitted',
          'Account deletion requests are currently handled by our support team. No account or local data has been deleted.',
        ),
      },
    ],
  );

  return (
    <ScrollView contentContainerStyle={{ padding: SPACE.md, paddingBottom: SPACE.xl }}>
      <View style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md }}>
        <Text style={{ color: C.text, fontSize: TYPE.section, fontWeight: '800', marginBottom: SPACE.sm }}>
          What account deletion does
        </Text>

        <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 23 }}>
          You can request account deletion through our support team. Self-service account deletion is currently being prepared.
        </Text>

        <Text style={{ color: C.text, fontSize: TYPE.body, fontWeight: '700', lineHeight: 23, marginTop: SPACE.md }}>
          Your local designs and media are not deleted.
        </Text>

        <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 23, marginTop: SPACE.xs }}>
          Designs, selected media, profile information, and exported files stay on this device. If you also want to remove local data, use the separate Clear all local data action in Settings after reading its warning. Do not uninstall or clear app storage if you need designs that have not been exported.
        </Text>
      </View>

      <Primary
        title="Delete My Account"
        icon="trash-outline"
        color={C.danger}
        style={{ marginTop: SPACE.md }}
        onPress={confirmDeletion}
      />

      <Text accessibilityRole="text" style={{ color: C.muted, fontSize: TYPE.caption, lineHeight: 19, textAlign: 'center', marginTop: SPACE.sm }}>
        {/* Account deletion is not yet automated. No account or local data will be removed from this screen. */}
      </Text>
    </ScrollView>
  );
}
