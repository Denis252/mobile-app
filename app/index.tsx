import { SafeAreaView, Text, View, StyleSheet } from "react-native";
export default function Home() {
  return <SafeAreaView style={s.page}><View style={s.mark}><Text style={s.markText}>П</Text></View>
    <Text style={s.brand}>П У Т Ь</Text><Text style={s.title}>Маленькие шаги.</Text><Text style={s.titleAccent}>Большие изменения.</Text>
    <Text style={s.copy}>Мобильный клиент подключается к тому же API и доменной логике, что и веб-приложение.</Text>
    <View style={s.card}><Text style={s.cardTitle}>Следующий шаг</Text><Text style={s.copy}>Настроить API URL, авторизацию, синхронизацию и нативные возможности устройства.</Text></View>
  </SafeAreaView>;
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:"#f8f8f3",padding:28,justifyContent:"center"},mark:{width:52,height:52,borderRadius:17,backgroundColor:"#315d48",alignItems:"center",justifyContent:"center"},markText:{color:"white",fontSize:28},brand:{color:"#315d48",letterSpacing:5,marginTop:16,fontWeight:"700"},title:{fontSize:36,color:"#20352c",marginTop:42,fontFamily:"Georgia"},titleAccent:{fontSize:36,color:"#315d48",fontFamily:"Georgia"},copy:{color:"#738178",lineHeight:23,marginTop:16},card:{backgroundColor:"white",borderRadius:20,padding:22,marginTop:36,borderWidth:1,borderColor:"#e4e9e1"},cardTitle:{fontSize:19,color:"#20352c",fontFamily:"Georgia"}});
