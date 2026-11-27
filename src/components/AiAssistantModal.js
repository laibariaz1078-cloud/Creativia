import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, C, RADIUS, SPACE, TYPE } from './ui';
import { generateAiDesign, testConnection } from '../api/client';

const TEXT_TASKS = [
  { key: 'generate', label: 'Generate', icon: 'sparkles-outline' },
  { key: 'rewrite', label: 'Rewrite', icon: 'create-outline' },
  { key: 'tone', label: 'Tone', icon: 'megaphone-outline' },
  { key: 'grammar', label: 'Grammar', icon: 'checkmark-done-outline' },
  { key: 'concise', label: 'Concise', icon: 'contract-outline' },
  { key: 'expand', label: 'Expand', icon: 'expand-outline' },
  { key: 'alternatives', label: 'Alternatives', icon: 'copy-outline' },
  { key: 'resume_summary', label: 'Resume Summary', icon: 'document-text-outline' },
  { key: 'card_tagline', label: 'Card Tagline', icon: 'pricetag-outline' },
  { key: 'invitation_wording', label: 'Invitation', icon: 'gift-outline' },
];

const TONE_OPTIONS = ['Professional', 'Friendly', 'Warm', 'Confident', 'Creative', 'Formal'];

const MODULE_PROMPTS = {
  resume: [
    'Write a concise summary for a software developer.',
    'Improve this experience bullet with measurable impact.',
    'Highlight leadership skills for a project manager resume.',
    'Polish this resume for an ATS screening.',
    'Describe technical skills for a recent graduate.',
  ],
  card: [
    'Create a memorable tagline for a design studio.',
    'Write a concise description for a real estate consultant.',
    'Make this brand message sound premium and trustworthy.',
    'Suggest a tagline for a technology business.',
    'Polish this service description for a business card.',
  ],
  invite: [
    'Write a warm wedding invitation message.',
    'Create a playful birthday party invitation.',
    'Draft an elegant engagement announcement.',
    'Write a festive Eid gathering invitation.',
    'Make this dinner invitation warm and concise.',
  ],
};

const DESIGN_PROMPTS = {
  resume: [
    'Suggest an ATS-friendly professional color palette.',
    'Recommend a readable font pairing and size hierarchy.',
    'Suggest clearer alignment and comfortable spacing.',
    'Improve contrast while keeping the resume formal.',
  ],
  card: [
    'Suggest a premium brand color palette.',
    'Recommend a clean font pairing for this business.',
    'Improve contact information alignment and readability.',
    'Suggest a modern, balanced business card layout.',
  ],
  invite: [
    'Suggest colors that suit this celebration.',
    'Recommend elegant fonts for the event title and details.',
    'Improve invitation text alignment and spacing.',
    'Suggest a decorative layout that keeps details readable.',
  ],
};

function suggestedPrompts(module, task) {
  if (task === 'design_suggestions') {
    return DESIGN_PROMPTS[module] || DESIGN_PROMPTS.invite;
  }
  if (task === 'generate') return MODULE_PROMPTS[module] || MODULE_PROMPTS.invite;

  const targets = {
    resume: 'resume text',
    card: 'business card copy',
    invite: 'invitation wording',
  };
  const target = targets[module] || 'design text';
  const instructions = {
    rewrite: `Rewrite this ${target} to make it clearer and stronger.`,
    tone: `Make this ${target} sound polished and professional.`,
    grammar: `Correct grammar and spelling in this ${target}.`,
    concise: `Make this ${target} shorter without losing key details.`,
    expand: `Expand this ${target} with relevant, useful detail.`,
    alternatives: `Give me three alternatives for this ${target}.`,
    resume_summary: 'Write a concise summary for a software developer.',
    card_tagline: 'Create a short, memorable tagline for this business.',
    invitation_wording: 'Write warm invitation wording for this event.',
  };
  const instruction = instructions[task] || MODULE_PROMPTS[module]?.[0] || MODULE_PROMPTS.invite[0];
  return [
    instruction,
    `Make the ${target} engaging and easy to understand.`,
    `Tailor the ${target} to its intended audience.`,
    `Keep the ${target} concise and well organized.`,
  ];
}

function taskPromptPlaceholder(module, task) {
  if (module === 'resume') return task === 'resume_summary'
    ? 'Example: 5 years in React Native and team leadership'
    : 'Example: Improve this summary for a senior software developer';
  if (module === 'card') return 'Example: Create a premium tagline for a real estate consultant';
  return 'Example: Write a warm wedding dinner invitation';
}

export default function AiAssistantModal({
  visible,
  onClose,
  design,
  selectedElement,
  onApplyText,
  onApplyDesign,
}) {
  const { fontScale } = useWindowDimensions();
  const [task, setTask] = useState('generate');
  const [selectedTone, setSelectedTone] = useState('Professional');
  const [prompt, setPrompt] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState(null);
  const [selectedVersion, setSelectedVersion] = useState(0);
  const isDesignTask = task === 'design_suggestions';
  const prompts = useMemo(() => suggestedPrompts(design?.appType, task), [design?.appType, task]);

  const moduleLabel = useMemo(() => ({
    resume: 'Resume Maker',
    card: 'Business Card Maker',
    invite: 'Invitation Maker',
  }[design?.appType] || 'Design Editor'), [design?.appType]);

  const close = () => {
    if (loading) return;
    setPrompt('');
    setError('');
    setResponse(null);
    setSelectedVersion(0);
    setPrivacyAccepted(false);
    onClose();
  };

  const checkConnection = async () => {
    setTestingConnection(true);
    try {
      const result = await testConnection();
      Alert.alert(
        'Connection successful',
        result?.ok ? 'The CustomApp API server is reachable.' : 'The API responded without confirming its health.',
      );
    } catch (requestError) {
      Alert.alert('Connection failed', requestError?.message || 'The API health check failed.');
    } finally {
      setTestingConnection(false);
    }
  };

  const generate = async () => {
    if (!prompt.trim()) {
      setError('Enter a prompt or choose a specific AI task.');
      return;
    }
    if (!privacyAccepted) {
      setError('Confirm the privacy notice before sending this content.');
      return;
    }
    setLoading(true);
    setError('');
    setResponse(null);
    setSelectedVersion(0);
    try {
      const result = await generateAiDesign({
        module: design.appType,
        task,
        prompt: prompt.trim(),
        ...(task === 'tone' ? { selectedTone } : {}),
        selectedText: selectedElement?.type === 'text' ? selectedElement.text || '' : '',
        selectedElement: selectedElement
          ? {
            type: selectedElement.type,
            fontFamily: selectedElement.fontFamily,
            fontSize: selectedElement.fontSize,
            align: selectedElement.align,
          }
          : undefined,
      });
      setResponse(result);
    } catch (requestError) {
      const code = requestError?.code;
      if (code === 'AI_RATE_LIMITED') {
        setError('You have reached the limit of 40 AI requests in the current 24-hour period.');
      } else if (code === 'AI_QUOTA_EXCEEDED') {
        setError('The free AI quota is temporarily exhausted. Please try again later.');
      } else if (code === 'AUTH_REQUIRED' || code === 'AUTHENTICATION_REQUIRED') {
        setError('Please sign in to use the AI Assistant.');
      } else if (code === 'INVALID_ACCESS_TOKEN') {
        setError('Your sign-in has expired. Please sign in again.');
      } else if (code === 'API_SERVER_UNREACHABLE') {
        setError('Could not reach the CustomApp API server.');
      } else if (code === 'API_REQUEST_TIMEOUT') {
        setError('The API request timed out. The Render server may still be waking up; please try again.');
      } else if (code === 'API_NO_INTERNET') {
        setError('There is no internet connection. Check your connection and try again.');
      } else if (code === 'API_SERVER_WAKING') {
        setError('The API server did not respond after retries. It may still be waking up; please try again.');
      } else if (code === 'AI_NETWORK_ERROR') {
        setError("The API server could not connect to Google Gemini. Check the server's outbound connection and try again.");
      } else if (code === 'AI_REQUEST_TIMEOUT') {
        setError('Google Gemini did not respond in time. Check server-to-Gemini connectivity and try again.');
      } else if (code === 'AI_PROVIDER_AUTH_FAILED') {
        setError('Google Gemini rejected the server API key or project access. Check the backend Gemini configuration.');
      } else if (code === 'AI_NOT_CONFIGURED' || code === 'AI_MODEL_NOT_CONFIGURED') {
        setError('The AI provider is not configured on the server. Contact support.');
      } else if (code === 'AI_MODEL_UNSUPPORTED') {
        setError('The configured Google Gemini model is unavailable. Contact support.');
      } else if (code === 'AI_INVALID_REQUEST') {
        setError('Google Gemini could not process this request. Please revise the prompt and try again.');
      } else if (code === 'AI_PROVIDER_UNAVAILABLE') {
        setError('Google Gemini is temporarily unavailable. Please try again shortly.');
      } else if (code === 'AI_PROVIDER_ERROR') {
        setError('Google Gemini could not complete this request. Please try again.');
      } else if (code === 'NETWORK_ERROR') {
        setError('Could not reach Supabase authentication. Check your connection and sign in again.');
      } else {
        setError(requestError?.message || 'The AI service is unavailable. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const apply = () => {
    if (!response) return;
    if (response.type === 'text') {
      const version = response.versions[selectedVersion];
      if (!version) return;
      onApplyText(selectedElement?.type === 'text' ? selectedElement.id : null, version.text);
    } else {
      onApplyDesign(response);
    }
    close();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={12}
      >
        <View style={[styles.sheet, { maxHeight: '92%' }]}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              <View style={styles.headerIcon}>
                <Ionicons name="sparkles" size={19} color={C.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>AI Design Assistant</Text>
                {/* <Text style={styles.subtitle}>{moduleLabel} · Free AI preview</Text> */}
              </View>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close AI Assistant"
              disabled={loading}
              onPress={close}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={21} color={C.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            <Text style={styles.sectionTitle}>CHOOSE A TASK</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.taskRow}>
              {TEXT_TASKS.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: task === item.key }}
                  onPress={() => { setTask(item.key); setResponse(null); setError(''); }}
                  style={[styles.taskChip, task === item.key && styles.taskChipActive]}
                >
                  <Ionicons name={item.icon} size={15} color={task === item.key ? C.accent : C.primary} />
                  <Text style={[styles.taskLabel, task === item.key && styles.taskLabelActive]}>{item.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: task === 'design_suggestions' }}
                onPress={() => { setTask('design_suggestions'); setResponse(null); setError(''); }}
                style={[styles.taskChip, task === 'design_suggestions' && styles.taskChipActive]}
              >
                <Ionicons name="color-palette-outline" size={15} color={task === 'design_suggestions' ? C.accent : C.primary} />
                <Text style={[styles.taskLabel, task === 'design_suggestions' && styles.taskLabelActive]}>Design Suggestions</Text>
              </TouchableOpacity>
            </ScrollView>

            {task === 'tone' ? (
              <View style={styles.toneOptions}>
                <Text style={styles.fieldLabel}>SELECT A TONE</Text>
                <View style={styles.toneRow}>
                  {TONE_OPTIONS.map((tone) => (
                    <TouchableOpacity
                      key={tone}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: selectedTone === tone }}
                      onPress={() => {
                        setSelectedTone(tone);
                        setResponse(null);
                        setError('');
                        setSelectedVersion(0);
                      }}
                      style={[styles.taskChip, selectedTone === tone && styles.taskChipActive]}
                    >
                      <Text style={[styles.taskLabel, selectedTone === tone && styles.taskLabelActive]}>{tone}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>What should the AI do?</Text>
            <TextInput
              accessibilityLabel="AI prompt"
              value={prompt}
              onChangeText={setPrompt}
              multiline
              maxLength={500}
              editable={!loading}
              placeholder={taskPromptPlaceholder(design?.appType, task)}
              placeholderTextColor={C.muted}
              style={[styles.promptInput, { lineHeight: Math.ceil(20 * fontScale), maxHeight: 150 }]}
            />

            <View style={styles.suggestionsHeader}>
              <Ionicons name="sparkles-outline" size={14} color={C.accent} />
              <Text style={styles.suggestionsTitle}>TRY THESE PROMPTS</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              contentContainerStyle={styles.suggestionsList}
            >
              {prompts.map((suggestion) => (
                <TouchableOpacity
                  key={suggestion}
                  accessibilityRole="button"
                  accessibilityLabel={`Use suggested prompt: ${suggestion}`}
                  disabled={loading}
                  onPress={() => setPrompt(suggestion)}
                  style={[styles.suggestionChip, loading && styles.suggestionChipDisabled]}
                >
                  <Text style={styles.suggestionText}>{suggestion}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {selectedElement?.type === 'text' ? (
              <View style={styles.contextCard}>
                <Ionicons name="text-outline" size={16} color={C.primary} />
                <Text numberOfLines={2} style={styles.contextText}>
                  Selected text: {selectedElement.text || 'Empty text'}
                </Text>
              </View>
            ) : (
              <View style={styles.contextCard}>
                <Ionicons name="information-circle-outline" size={16} color={C.muted} />
                <Text style={styles.contextText}>
                  {isDesignTask
                    ? 'The current design and module context will be used.'
                    : 'AI text will be added as a new text layer. Existing design content will be preserved.'}
                </Text>
              </View>
            )}

            <TouchableOpacity
              accessibilityRole="checkbox"
              accessibilityState={{ checked: privacyAccepted, disabled: loading }}
              disabled={loading}
              onPress={() => setPrivacyAccepted((current) => !current)}
              style={styles.privacyRow}
            >
              <Ionicons
                name={privacyAccepted ? 'checkbox' : 'square-outline'}
                size={21}
                color={privacyAccepted ? C.accent : C.muted}
              />
              <Text style={styles.privacyText}>
                I understand the prompt and selected text may be sent to Google Gemini for processing. Do not include passwords, financial details or unnecessary personal information.
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Test connection"
              disabled={loading || testingConnection}
              onPress={checkConnection}
              style={styles.connectionTestButton}
            >
              <Text style={styles.connectionTestText}>
                {testingConnection ? 'Testing connection...' : 'Test connection'}
              </Text>
            </TouchableOpacity>

            {error ? (
              <View accessibilityRole="alert" style={styles.errorCard}>
                <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {response?.type === 'text' ? (
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>PREVIEW</Text>
                {!!response.summary && <Text style={styles.summaryText}>{response.summary}</Text>}
                {response.versions.map((version, index) => (
                  <TouchableOpacity
                    key={`${version.label}-${index}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: selectedVersion === index }}
                    onPress={() => setSelectedVersion(index)}
                    style={[styles.versionCard, selectedVersion === index && styles.versionCardActive]}
                  >
                    <Text style={styles.versionLabel}>{version.label}</Text>
                    <Text style={styles.versionText}>{version.text}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {response?.type === 'design_suggestions' ? (
              <View style={styles.previewCard}>
                <Text style={styles.previewTitle}>DESIGN PREVIEW</Text>
                {!!response.summary && <Text style={styles.summaryText}>{response.summary}</Text>}
                {response.suggestions.colors ? (
                  <View style={styles.paletteRow}>
                    {Object.entries(response.suggestions.colors).map(([name, color]) => (
                      <View key={name} style={styles.swatchWrap}>
                        <View style={[styles.swatch, { backgroundColor: color }]} />
                        <Text style={styles.swatchLabel}>{name}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {response.suggestions.fonts ? (
                  <Text style={styles.previewDetail}>
                    Fonts: Heading {response.suggestions.fonts.heading || 'unchanged'} · Body {response.suggestions.fonts.body || 'unchanged'}
                  </Text>
                ) : null}
                {response.suggestions.typography ? (
                  <Text style={styles.previewDetail}>
                    Typography: Heading {response.suggestions.typography.headingSize || 'unchanged'} · Body {response.suggestions.typography.bodySize || 'unchanged'}
                  </Text>
                ) : null}
                {response.suggestions.layout ? (
                  <Text style={styles.previewDetail}>
                    Layout: {response.suggestions.layout.alignment || 'unchanged'} · {response.suggestions.layout.spacing || 'unchanged'}
                    {response.suggestions.layout.note ? `\n${response.suggestions.layout.note}` : ''}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            <Btn icon="close-outline" label="Cancel" onPress={close} disabled={loading} />
            {response ? (
              <Btn
                icon="checkmark-circle-outline"
                label="Apply"
                color={C.primary}
                disabled={loading}
                onPress={apply}
              />
            ) : (
              <Btn
                icon={loading ? 'hourglass-outline' : 'sparkles-outline'}
                label={loading ? 'Generating...' : 'Generate'}
                color={C.primary}
                disabled={loading}
                onPress={generate}
              />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, overflow: 'hidden' },
  header: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.md, borderBottomWidth: 1, borderBottomColor: C.border },
  headerTitle: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerIcon: { width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  title: { color: C.text, fontSize: TYPE.section, fontWeight: '800' },
  subtitle: { color: C.muted, fontSize: TYPE.caption, marginTop: 2 },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: SPACE.md, paddingBottom: SPACE.sm },
  sectionTitle: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: SPACE.xs },
  taskRow: { paddingRight: SPACE.xs, paddingBottom: SPACE.sm },
  toneOptions: { marginBottom: SPACE.xs },
  toneRow: { flexDirection: 'row', flexWrap: 'wrap' },
  taskChip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', marginRight: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: C.border, backgroundColor: '#FFFFFF' },
  taskChipActive: { backgroundColor: '#F6F5FD', borderColor: '#C9C8F0' },
  taskLabel: { color: C.text, fontSize: TYPE.caption, fontWeight: '700', marginLeft: 5 },
  taskLabelActive: { color: C.accent },
  fieldLabel: { color: C.text, fontSize: TYPE.body, fontWeight: '700', marginBottom: SPACE.xs },
  promptInput: { minHeight: 96, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', color: C.text, fontSize: TYPE.body, padding: SPACE.sm, textAlignVertical: 'top' },
  suggestionsHeader: { flexDirection: 'row', alignItems: 'center', marginTop: SPACE.sm, marginBottom: SPACE.xs },
  suggestionsTitle: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginLeft: 5 },
  suggestionsList: { flexDirection: 'row', marginRight: -SPACE.xs, marginBottom: SPACE.xs },
  suggestionChip: { maxWidth: 'min-content', minHeight: 36, justifyContent: 'center', borderRadius: RADIUS.pill, borderWidth: 1, borderColor: '#D8CCFA', backgroundColor: '#F6F5FD', paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, marginRight: SPACE.xs, marginBottom: SPACE.xs },
  suggestionChipDisabled: { opacity: 0.6 },
  suggestionText: { color: C.primary, fontSize: TYPE.caption, fontWeight: '600' },
  contextCard: { minHeight: 44, flexDirection: 'row', alignItems: 'center', marginTop: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: C.bg, paddingHorizontal: SPACE.sm },
  contextText: { flex: 1, color: C.muted, fontSize: TYPE.caption, marginLeft: SPACE.xs },
  privacyRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: SPACE.sm, paddingVertical: SPACE.xs },
  privacyText: { flex: 1, color: C.muted, fontSize: 11, lineHeight: 16, marginLeft: SPACE.xs },
  connectionTestButton: { alignSelf: 'flex-start', paddingVertical: SPACE.xs },
  connectionTestText: { color: C.accent, fontSize: TYPE.caption, fontWeight: '700' },
  errorCard: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderColor: '#F2D1D1', backgroundColor: '#FFF5F5', borderRadius: RADIUS.md, padding: SPACE.sm, marginTop: SPACE.sm },
  errorText: { flex: 1, color: '#B42318', fontSize: TYPE.caption, lineHeight: 18, marginLeft: SPACE.xs },
  previewCard: { marginTop: SPACE.sm, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', padding: SPACE.sm },
  previewTitle: { color: C.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: SPACE.xs },
  summaryText: { color: C.muted, fontSize: TYPE.caption, lineHeight: 18, marginBottom: SPACE.xs },
  versionCard: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, padding: SPACE.sm, marginTop: SPACE.xs },
  versionCardActive: { borderColor: C.accent, backgroundColor: '#F8F7FF' },
  versionLabel: { color: C.primary, fontSize: TYPE.caption, fontWeight: '800', marginBottom: 4 },
  versionText: { color: C.text, fontSize: TYPE.body, lineHeight: 20 },
  paletteRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: SPACE.xs },
  swatchWrap: { width: 72, alignItems: 'center', marginRight: SPACE.xs, marginBottom: SPACE.xs },
  swatch: { width: 52, height: 52, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border },
  swatchLabel: { color: C.muted, fontSize: 9, marginTop: 3, textTransform: 'capitalize' },
  previewDetail: { color: C.text, fontSize: TYPE.caption, lineHeight: 18, marginTop: SPACE.xs },
  actions: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs },
});
