export function goBackOrNavigate(navigation, fallbackRoute = 'Home') {
  if (navigation.canGoBack()) {
    navigation.goBack();
    return;
  }
  navigation.navigate(fallbackRoute);
}

export function shouldConfirmEditorExit({ allowLeave, dirty }) {
  return !allowLeave && dirty;
}
