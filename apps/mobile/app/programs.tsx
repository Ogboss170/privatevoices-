import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { Award, ChevronLeft, Sparkles } from 'lucide-react-native'
import { supabase } from '../lib/supabase'
import { colors } from '../constants/colors'

interface CreatorProgram {
  id: string
  slug: string
  title: string
  description: string
  benefits: string[]
  min_posts: number
  min_followers: number
}

export default function MobileProgramsScreen() {
  const router = useRouter()
  const [userId, setUserId] = useState<string | null>(null)
  const [programs, setPrograms] = useState<CreatorProgram[]>([])
  const [applications, setApplications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProgram, setSelectedProgram] = useState<CreatorProgram | null>(null)
  const [pitch, setPitch] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    const { data: userRes } = await supabase.auth.getUser()
    const uid = userRes.user?.id || null
    setUserId(uid)

    const { data: progData } = await supabase
      .from('creator_programs')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
    setPrograms((progData as CreatorProgram[]) ?? [])

    if (uid) {
      const { data: myApps } = await supabase.from('program_applications').select('*').eq('user_id', uid)
      setApplications(myApps ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSubmit() {
    if (!userId || !selectedProgram || !pitch.trim()) return
    setSubmitting(true)
    const { error } = await supabase.from('program_applications').insert({
      program_id: selectedProgram.id,
      user_id: userId,
      pitch: pitch.trim(),
      portfolio_url: portfolioUrl.trim() || null,
    })
    if (error) {
      Alert.alert('Error', error.message)
    } else {
      Alert.alert('Submitted', `Application sent for ${selectedProgram.title}.`)
      setSelectedProgram(null)
      setPitch('')
      setPortfolioUrl('')
      await loadData()
    }
    setSubmitting(false)
  }

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={22} color={colors.gray900} />
        </TouchableOpacity>
        <Award size={20} color={colors.brand} />
        <Text style={styles.headerTitle}>Creator &amp; Community Programs</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
        ) : (
          programs.map((prog) => {
            const app = applications.find((a) => a.program_id === prog.id)
            return (
              <View key={prog.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={15} color={colors.brand} />
                      <Text style={styles.title}>{prog.title}</Text>
                    </View>
                    <Text style={styles.desc}>{prog.description}</Text>
                  </View>
                  {app ? (
                    <View style={styles.statusPill}>
                      <Text style={styles.statusText}>{String(app.status).toUpperCase()}</Text>
                    </View>
                  ) : (
                    <TouchableOpacity onPress={() => setSelectedProgram(prog)} style={styles.applyBtn}>
                      <Text style={styles.applyBtnText}>Apply</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.benefitsRow}>
                  {prog.benefits.map((b) => (
                    <View key={b} style={styles.benefitChip}>
                      <Text style={styles.benefitText}>{b}</Text>
                    </View>
                  ))}
                </View>

                <Text style={styles.meta}>
                  Suggested: {prog.min_posts} posts • {prog.min_followers} followers
                </Text>
              </View>
            )
          })
        )}

        {selectedProgram && (
          <View style={[styles.card, { borderColor: colors.brand }]}>
            <Text style={styles.title}>Apply: {selectedProgram.title}</Text>
            <TextInput
              value={pitch}
              onChangeText={setPitch}
              placeholder="Tell us about your voices or community..."
              placeholderTextColor={colors.gray400}
              multiline
              style={[styles.input, { minHeight: 72 }]}
            />
            <TextInput
              value={portfolioUrl}
              onChangeText={setPortfolioUrl}
              placeholder="Portfolio or community link (optional)"
              placeholderTextColor={colors.gray400}
              style={styles.input}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setSelectedProgram(null)}
                style={[styles.applyBtn, { backgroundColor: colors.gray100 }]}
              >
                <Text style={{ color: colors.gray700, fontWeight: '700', fontSize: 12 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={submitting || !pitch.trim()}
                onPress={handleSubmit}
                style={[styles.applyBtn, { flex: 1, alignItems: 'center', opacity: submitting || !pitch.trim() ? 0.5 : 1 }]}
              >
                <Text style={styles.applyBtnText}>{submitting ? 'Submitting...' : 'Submit Application'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.gray900 },
  content: { padding: 16, gap: 12 },
  card: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: '#fff',
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 15, fontWeight: '700', color: colors.gray900 },
  desc: { fontSize: 12, color: colors.gray600, marginTop: 4, lineHeight: 17 },
  applyBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  applyBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  statusPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusText: { color: '#b45309', fontSize: 10, fontWeight: '700' },
  benefitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  benefitChip: {
    backgroundColor: '#f3e8ff',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  benefitText: { color: '#7e22ce', fontSize: 11, fontWeight: '600' },
  meta: { fontSize: 11, color: colors.gray400 },
  input: {
    borderWidth: 1,
    borderColor: colors.gray200,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.gray900,
  },
})
