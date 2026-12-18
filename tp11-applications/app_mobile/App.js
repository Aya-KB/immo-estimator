import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';

import { DEMO_EMAIL, DEMO_MOT_DE_PASSE, TEMOIN, TYPES, VILLES } from './src/config';
import { estimate, login } from './src/service';

const CHAMPS = [
  ['surface', 'Surface (m2)'], ['chambres', 'Chambres'], ['score_quartier', 'Score quartier (1-10)'],
  ['age', 'Age (annees)'], ['etage', 'Etage'],
];
const OPTIONS = [['jardin', 'Jardin'], ['parking', 'Parking'], ['piscine', 'Piscine']];
const dh = (n) => `${Math.round(n).toLocaleString('fr-FR')} DH`;

function Selecteur({ titre, valeurs, valeur, onChange }) {
  return (
    <View style={s.bloc}>
      <Text style={s.label}>{titre}</Text>
      <View style={s.puces}>
        {valeurs.map((v) => (
          <Pressable key={v} onPress={() => onChange(v)} style={[s.puce, v === valeur && s.puceActive]}>
            <Text style={[s.puceTexte, v === valeur && s.puceTexteActive]}>{v}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  // quatre etats : 'formulaire' | 'chargement' | 'resultat' | 'erreur'
  const [etat, setEtat] = useState('formulaire');
  const [bien, setBien] = useState(() => Object.fromEntries(
    Object.entries(TEMOIN).map(([k, v]) => [k, typeof v === 'number' && !['jardin', 'parking', 'piscine'].includes(k) ? String(v) : v]),
  ));
  const [resultat, setResultat] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [jeton, setJeton] = useState(null);

  const maj = (cle, valeur) => setBien((b) => ({ ...b, [cle]: valeur }));

  async function envoyer() {
    setEtat('chargement');
    try {
      const corps = { ...bien };
      CHAMPS.forEach(([c]) => { corps[c] = Number(String(bien[c]).replace(',', '.')); });
      let j = jeton;
      if (!j) { j = await login(DEMO_EMAIL, DEMO_MOT_DE_PASSE); setJeton(j); }
      try {
        setResultat(await estimate(j, corps));
      } catch (e) {
        if (e.code !== 'auth') throw e;         // jeton expire : une seule reconnexion
        j = await login(DEMO_EMAIL, DEMO_MOT_DE_PASSE); setJeton(j);
        setResultat(await estimate(j, corps));
      }
      setEtat('resultat');
    } catch (e) {
      setErreur({ message: e.message, requestId: e.requestId ?? null });
      setEtat('erreur');
    }
  }

  return (
    <SafeAreaView style={s.ecran}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.contenu}>
        <Text style={s.titre}>ImmoAI Maroc</Text>
        <Text style={s.sousTitre}>Estimation du prix d'un bien</Text>

        {etat === 'formulaire' && (
          <View>
            <Selecteur titre="Ville" valeurs={VILLES} valeur={bien.ville} onChange={(v) => maj('ville', v)} />
            <Selecteur titre="Type de bien" valeurs={TYPES} valeur={bien.type_bien} onChange={(v) => maj('type_bien', v)} />
            {CHAMPS.map(([c, lib]) => (
              <View key={c} style={s.bloc}>
                <Text style={s.label}>{lib}</Text>
                <TextInput style={s.champ} keyboardType="numeric" value={String(bien[c])}
                  onChangeText={(t) => maj(c, t)} accessibilityLabel={lib} />
              </View>
            ))}
            {OPTIONS.map(([c, lib]) => (
              <View key={c} style={s.ligne}>
                <Text style={s.label}>{lib}</Text>
                <Switch value={bien[c] === 1} onValueChange={(v) => maj(c, v ? 1 : 0)} />
              </View>
            ))}
            <Pressable style={s.bouton} onPress={envoyer}><Text style={s.boutonTexte}>Estimer</Text></Pressable>
          </View>
        )}

        {etat === 'chargement' && (
          <View style={s.centre}><ActivityIndicator size="large" color="#0f766e" /><Text>Estimation en cours...</Text></View>
        )}

        {etat === 'resultat' && resultat && (
          <View style={[s.carte, s.ok]}>
            <Text style={s.prix}>{dh(resultat.prix)}</Text>
            <Text>Fourchette : {dh(resultat.bas)} - {dh(resultat.haut)}</Text>
            <Text style={s.petit}>Modele : {resultat.version_modele}</Text>
            <Text style={s.petit} selectable>Reference : {resultat.requestId}</Text>
            <Pressable style={s.bouton} onPress={() => setEtat('formulaire')}><Text style={s.boutonTexte}>Nouvelle estimation</Text></Pressable>
          </View>
        )}

        {etat === 'erreur' && erreur && (
          <View style={[s.carte, s.ko]}>
            <Text style={s.erreurTexte}>{erreur.message}</Text>
            {erreur.requestId && <Text style={s.petit} selectable>Reference : {erreur.requestId}</Text>}
            <Pressable style={s.bouton} onPress={() => setEtat('formulaire')}><Text style={s.boutonTexte}>Modifier et reessayer</Text></Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: '#f8fafc' },
  contenu: { padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  titre: { fontSize: 26, fontWeight: '700', color: '#0f766e' },
  sousTitre: { color: '#64748b', marginBottom: 16 },
  bloc: { marginBottom: 12 },
  ligne: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  label: { fontWeight: '600', marginBottom: 4, color: '#1f2937' },
  champ: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, padding: 10, backgroundColor: '#fff' },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  puce: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#fff' },
  puceActive: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  puceTexte: { color: '#1f2937' },
  puceTexteActive: { color: '#fff' },
  bouton: { backgroundColor: '#0f766e', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  boutonTexte: { color: '#fff', fontWeight: '700' },
  centre: { alignItems: 'center', padding: 40, gap: 12 },
  carte: { padding: 20, borderRadius: 10, borderWidth: 1, gap: 6 },
  ok: { backgroundColor: '#ecfdf5', borderColor: '#10b981' },
  ko: { backgroundColor: '#fef2f2', borderColor: '#ef4444' },
  prix: { fontSize: 30, fontWeight: '800', color: '#065f46' },
  erreurTexte: { color: '#991b1b', fontWeight: '600' },
  petit: { color: '#64748b', fontSize: 12 },
});
