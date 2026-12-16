package com.laemusic.listener

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal val listenerAuthSheets=setOf("login","register","recover","reset","verify","security")

@Composable private fun SecretField(value:String,change:(String)->Unit,label:String){
    var visible by remember {mutableStateOf(false)}
    OutlinedTextField(value,change,label={Text(label)},singleLine=true,modifier=Modifier.fillMaxWidth(),
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),visualTransformation=if(visible)VisualTransformation.None else PasswordVisualTransformation(),
        trailingIcon={IconButton(onClick={visible=!visible}){Icon(if(visible)Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,if(visible)"Hide ${label.lowercase()}" else "Show ${label.lowercase()}")}})
}

@Composable private fun AuthFeedback(s:ListeningState){
    s.loginError?.let {Text(it,color=MaterialTheme.colorScheme.error,modifier=Modifier.testTag("login-error").semantics {liveRegion=LiveRegionMode.Polite})}
    s.authMessage?.takeIf {it.isNotBlank()}?.let {Text(it,modifier=Modifier.testTag("auth-message").semantics {liveRegion=LiveRegionMode.Polite},fontSize=13.sp)}
}

@Composable internal fun ListenerAuthSheet(s:ListeningState,model:ListeningViewModel){
    var email by remember(s.sheet){mutableStateOf(s.user?.optString("email").orEmpty())}
    var name by remember {mutableStateOf("")}
    // Passwords intentionally use ordinary memory, never saved instance state or preferences.
    var password by remember(s.sheet){mutableStateOf("")}
    var confirmation by remember(s.sheet){mutableStateOf("")}
    var connectArtist by remember {mutableStateOf(false)}
    var referral by remember {mutableStateOf("")}
    var showReferral by remember {mutableStateOf(false)}
    var accountUrl by remember(s.sheet,s.accountLink){mutableStateOf("")}
    val context=LocalContext.current
    val focus=LocalFocusManager.current
    val keyboard=LocalSoftwareKeyboardController.current
    fun finishEntry(){focus.clearFocus();keyboard?.hide()}
    val mode=s.sheet ?: "login"
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom=26.dp),verticalArrangement=Arrangement.spacedBy(13.dp)){
        Text(when(mode){"register"->"Create listener account";"recover"->"Recover password";"reset"->"Set a new password";"verify"->"Verify email";"security"->"Account security";else->"Welcome back."},style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
        if(s.sharedSongId!=null&&mode in setOf("login","register"))Text("Your shared song will be kept while you sign in.",fontSize=13.sp)
        when(mode){
            "login","register","recover"->{
                if(mode=="login")Text("Use the same email and password as your LAE-MUSIC website account.",fontSize=13.sp)
                if(mode=="register")OutlinedTextField(name,{name=it},label={Text("Display name")},singleLine=true,modifier=Modifier.fillMaxWidth())
                OutlinedTextField(email,{email=it},label={Text("Email address")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email),modifier=Modifier.fillMaxWidth())
                if(mode!="recover")SecretField(password,{password=it},"Password")
                if(mode=="register"){
                    Text("Use 10–128 characters. Passwords are case-sensitive.",fontSize=12.sp)
                    SecretField(confirmation,{confirmation=it},"Confirm password")
                    TextButton(onClick={showReferral=!showReferral},enabled=!s.loginBusy){Text("Referral code (optional)")}
                    if(showReferral)OutlinedTextField(referral,{referral=it},label={Text("Referral code")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),modifier=Modifier.fillMaxWidth())
                    Row {TextButton(onClick={context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("${BuildConfig.API_ORIGIN}/terms")))}){Text("Terms")};TextButton(onClick={context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("${BuildConfig.API_ORIGIN}/privacy")))}){Text("Privacy")}}
                }
                if(mode=="login")Row(verticalAlignment=Alignment.CenterVertically){Checkbox(connectArtist,{connectArtist=it},enabled=!s.loginBusy);Text("Connect listening to my existing artist account",fontSize=13.sp)}
                AuthFeedback(s)
                Button(onClick={finishEntry();when(mode){"register"->model.register(name,email,password,confirmation,referral);"recover"->model.recover(email);else->model.login(email,password,connectArtist)}},enabled=!s.loginBusy&&email.isNotBlank()&&(mode=="recover"||password.isNotEmpty()&&(mode!="register"||name.isNotBlank()&&confirmation.isNotEmpty())),modifier=Modifier.fillMaxWidth().testTag(if(mode=="login")"login-submit" else "auth-submit")){
                    if(s.loginBusy)CircularProgressIndicator(Modifier.size(20.dp),strokeWidth=2.dp) else Text(when(mode){"register"->"Create free account";"recover"->"Send reset email";else->"Sign in"})
                }
                if(mode=="login"){
                    TextButton(onClick={model.show("register")},enabled=!s.loginBusy){Text("Create a free listener account")}
                    TextButton(onClick={model.show("recover")},enabled=!s.loginBusy){Text("Forgot password?")}
                }else{
                    TextButton(onClick={model.show("login")},enabled=!s.loginBusy){Text("Sign in instead")}
                    if(mode=="recover")TextButton(onClick={model.show("reset")},enabled=!s.loginBusy){Text("Enter reset link from email")}
                }
            }
            "reset","verify"->{
                if(s.accountLink==null){
                    Text("Open your email link in LAE-MUSIC, or paste it below.",fontSize=13.sp)
                    OutlinedTextField(accountUrl,{accountUrl=it},label={Text(if(mode=="reset")"Password reset link" else "Email verification link")},singleLine=true,visualTransformation=PasswordVisualTransformation(),modifier=Modifier.fillMaxWidth())
                }else Text("Your email link is ready.",fontSize=13.sp)
                if(mode=="reset"){SecretField(password,{password=it},"New password");SecretField(confirmation,{confirmation=it},"Confirm new password");Text("Use 10–128 characters.",fontSize=12.sp)}
                AuthFeedback(s)
                Button(onClick={finishEntry();model.consumeLink(accountUrl,password,confirmation)},enabled=!s.loginBusy&&(s.accountLink!=null||accountUrl.isNotBlank())&&(mode!="reset"||password.isNotEmpty()&&confirmation.isNotEmpty()),modifier=Modifier.fillMaxWidth().testTag("account-link-submit")){
                    if(s.loginBusy)CircularProgressIndicator(Modifier.size(20.dp),strokeWidth=2.dp) else Text(if(mode=="reset")"Update password" else "Confirm email verification")
                }
                TextButton(onClick={model.show(if(mode=="reset")"recover" else if(s.user!=null)"security" else "login")},enabled=!s.loginBusy){Text(if(mode=="reset")"Request a new link" else "Back to account")}
            }
            "security"->{
                Text(s.user?.optString("email").orEmpty(),fontSize=14.sp)
                val verified=s.accountSecurity?.optString("email_verified_at")?.let {it.isNotBlank()&&it!="null"}==true
                Text(if(verified)"Email verified" else "Email verification",fontWeight=FontWeight.SemiBold)
                if(!verified){Button(onClick=model::verificationRequest,enabled=!s.loginBusy,modifier=Modifier.fillMaxWidth()){Text("Send verification email")};TextButton(onClick={model.show("verify")},enabled=!s.loginBusy){Text("Enter verification link from email")}}
                TextButton(onClick={model.show("recover")},enabled=!s.loginBusy){Text("Recover or reset password")}
                AuthFeedback(s)
            }
        }
    }
}
