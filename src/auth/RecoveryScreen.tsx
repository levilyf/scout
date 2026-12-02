import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radii, spacing, typography } from "../design/tokens";
import { Field, PrimaryButton, Screen } from "../ui/primitives";
import type { AuthAdapter, AuthSession } from "./contracts";
import { testAuthAdapter } from "./testAdapter";
import { validateEmail } from "./validation";

export function RecoveryScreen({ adapter = testAuthAdapter, onBack }: { adapter?: AuthAdapter; onBack?: () => void }) {
  const [email,setEmail]=useState("");
  const [message,setMessage]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [loading,setLoading]=useState(false);
  const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(!cooldown)return;const timer=setInterval(()=>setCooldown(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer);},[cooldown]);
  async function submit(){
    const validationError=validateEmail(email);
    if(validationError){setError(validationError);return;}
    if(cooldown)return;
    setLoading(true);setError(null);
    try{await adapter.requestPasswordReset(email.trim().toLowerCase());setMessage("If an account matches, we sent a reset link.");setCooldown(60);}
    catch(cause){setError(cause instanceof Error?cause.message:"Could not send reset link. Try again.");}
    finally{setLoading(false);}
  }
  return <Screen style={styles.screen}>
    <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable>
    <View style={styles.content}>
      <View style={styles.iconWell}><Text style={styles.lock}>♙</Text></View>
      <Text style={styles.title}>Reset your password</Text>
      <Text style={styles.description}>Enter your email and we'll send you a reset link.</Text>
      <Field autoCapitalize="none" keyboardType="email-address" label="Email address" onChangeText={setEmail} placeholder="you@example.com" value={email}/>
      {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
      {message?<Text style={styles.message}>{message}</Text>:null}
      <PrimaryButton disabled={loading||Boolean(cooldown)} onPress={submit}>{loading?"Sending…":cooldown?"Resend in "+cooldown+"s":"Send link"}</PrimaryButton>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backToLogin}><Text style={styles.backToLoginText}>Back to login</Text></Pressable>
    </View>
  </Screen>;
}

export function VerificationScreen({ adapter = testAuthAdapter, email, onBack, onVerified }: { adapter?: AuthAdapter; email: string; onBack?: () => void; onVerified?: (session: AuthSession) => void }) {
  const [code,setCode]=useState("");
  const [error,setError]=useState<string|null>(null);
  const [message,setMessage]=useState<string|null>(null);
  const [loading,setLoading]=useState(false);
  const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(!cooldown)return;const timer=setInterval(()=>setCooldown(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer);},[cooldown]);

  async function verify(){
    if(code.length!==6){setError("Enter the 6-digit code from your email.");return;}
    setLoading(true);setError(null);setMessage(null);
    try{const nextSession=await adapter.verifySignupOtp(email.trim().toLowerCase(),code);onVerified?.(nextSession);}
    catch(cause){setError(cause instanceof Error?cause.message:"That code could not be verified. Check it and try again.");}
    finally{setLoading(false);}
  }
  async function resend(){
    if(cooldown||loading)return;
    setLoading(true);setError(null);setMessage(null);
    try{await adapter.resendVerification(email.trim().toLowerCase());setMessage("A fresh code has been requested. Check your inbox and spam folder.");setCode("");setCooldown(60);}
    catch(cause){setError(cause instanceof Error?cause.message:"Could not resend the code. Try again in a moment.");}
    finally{setLoading(false);}
  }

  return <Screen style={styles.screen}>
    <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable>
    <View style={styles.content}>
      <View style={styles.iconWell}><Text style={styles.envelope}>✉</Text></View>
      <Text style={styles.title}>Check your inbox</Text>
      <Text style={styles.description}>Enter the 6-digit verification code sent to</Text>
      <Text style={styles.email}>{email}</Text>
      <View style={styles.codeWrap}>
        <View style={styles.codeBoxes} pointerEvents="none">
          {Array.from({length:6},(_,index)=><View key={index} style={[styles.codeBox,index===code.length&&styles.codeBoxActive]}><Text style={styles.codeDigit}>{code[index]??""}</Text></View>)}
        </View>
        <TextInput
          accessibilityLabel="Six-digit email verification code"
          autoComplete="one-time-code"
          autoCorrect={false}
          caretHidden
          keyboardType="number-pad"
          maxLength={6}
          onChangeText={value=>{setCode(value.replace(/\\D/g,"").slice(0,6));setError(null);}}
          returnKeyType="done"
          style={styles.codeInput}
          textContentType="oneTimeCode"
          value={code}
        />
      </View>
      {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
      {message?<Text style={styles.message}>{message}</Text>:null}
      <PrimaryButton disabled={loading||code.length!==6} onPress={verify}>{loading?"Verifying…":"Verify email"}</PrimaryButton>
      <Pressable accessibilityRole="button" disabled={loading||Boolean(cooldown)} onPress={resend} style={styles.resend}>
        <Text style={styles.resendText}>{cooldown?"Send a new code in "+cooldown+"s":"Didn't get a code? Resend"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backToLogin}><Text style={styles.backToLoginText}>Use a different email</Text></Pressable>
    </View>
  </Screen>;
}

const styles=StyleSheet.create({
 screen:{paddingHorizontal:20,paddingTop:10,paddingBottom:20},
 back:{height:42,justifyContent:"center"},backText:{color:colors.primaryText,fontSize:28},
 content:{flex:1,justifyContent:"center",gap:spacing.sm},
 iconWell:{alignItems:"center",alignSelf:"center",backgroundColor:colors.elevated,borderRadius:22,height:76,justifyContent:"center",marginBottom:12,width:76},
 lock:{color:colors.primaryText,fontSize:30},envelope:{color:colors.primaryText,fontSize:33},
 title:{color:colors.primaryText,...typography.section,fontSize:22,textAlign:"center"},
 description:{color:colors.secondaryText,...typography.body,fontSize:13,marginTop:3,textAlign:"center"},
 email:{color:colors.primaryText,...typography.body,fontSize:14,fontWeight:"600",marginBottom:18,textAlign:"center"},
 codeWrap:{height:62,justifyContent:"center",marginBottom:10},
 codeBoxes:{flexDirection:"row",gap:8,justifyContent:"center"},
 codeBox:{alignItems:"center",backgroundColor:colors.elevated,borderColor:colors.border,borderRadius:radii.md,borderWidth:1,height:54,justifyContent:"center",width:43},
 codeBoxActive:{borderColor:colors.primaryText},
 codeDigit:{color:colors.primaryText,fontSize:22,fontWeight:"600"},
 codeInput:{...StyleSheet.absoluteFillObject,color:"transparent",fontSize:28,letterSpacing:20,opacity:0,textAlign:"center"},
 message:{color:colors.secondaryText,...typography.metadata,textAlign:"center"},
 error:{color:colors.danger,...typography.metadata,textAlign:"center"},
 backToLogin:{alignItems:"center",padding:12},backToLoginText:{color:colors.secondaryText,...typography.metadata},
 resend:{alignItems:"center",padding:12},resendText:{color:colors.secondaryText,...typography.metadata},
});
