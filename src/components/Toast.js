import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, RADIUS, SPACE, TYPE } from './ui';
const { enqueueToast, removeToast } = require('./toastQueue.cjs');

const ToastContext = createContext(null);
const VARIANTS = {
  success: { color: C.ok, icon: 'checkmark-circle' },
  error: { color: C.danger, icon: 'alert-circle' },
  warning: { color: '#A15C00', icon: 'warning' },
  info: { color: C.accent, icon: 'information-circle' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const insets = useSafeAreaInsets();
  const toast = toasts[0] || null;

  const dismissToast = useCallback((id) => {
    setToasts((current) => removeToast(current, id));
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    const item = { id: ++nextId.current, message, type: VARIANTS[type] ? type : 'info' };
    setToasts((current) => enqueueToast(current, item));
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => dismissToast(toast.id), 3000);
    return () => clearTimeout(timer);
  }, [toast, dismissToast]);

  const variant = toast ? VARIANTS[toast.type] : null;

  return (
    <ToastContext.Provider value={showToast}>
      <View style={styles.root}>
        {children}
        {toast ? (
          <View pointerEvents="box-none" style={[styles.overlay, { bottom: Math.max(16, insets.bottom + 12) }]}>
            <Pressable
              accessibilityRole="alert"
              accessibilityLabel={`${toast.message}. Dismiss notification`}
              accessibilityLiveRegion="polite"
              onPress={() => dismissToast(toast.id)}
              style={styles.toast}
            >
              <Ionicons name={variant.icon} size={21} color={variant.color} />
              <Text style={styles.message}>{toast.message}</Text>
              <Ionicons name="close" size={18} color={C.muted} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error('useToast must be used within ToastProvider.');
  return showToast;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { position: 'absolute', zIndex: 10000, elevation: 10000, left: 0, right: 0, alignItems: 'center', paddingHorizontal: SPACE.md },
  toast: { maxWidth: 560, minHeight: 48, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs, flexDirection: 'row', alignItems: 'center', elevation: 10000, shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  message: { flex: 1, color: C.text, fontSize: TYPE.body, fontWeight: '700', marginLeft: SPACE.sm },
});
