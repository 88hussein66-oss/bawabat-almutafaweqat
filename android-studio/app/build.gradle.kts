import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val sealedPortalEndpoint: String =
    (project.findProperty("SEALED_PORTAL_ENDPOINT") as String?)?.trim() ?: ""

val keystoreProperties = Properties().apply {
    val propsFile = rootProject.file("keystore.properties")
    if (propsFile.exists()) {
        propsFile.inputStream().use { load(it) }
    }
}

android {
    namespace = "iq.edu.abu_edwad_baneen"
    compileSdk = 35

    defaultConfig {
        applicationId = "iq.edu.abu_edwad_baneen"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "2.1.0"

        // الرمز المشفر للاستضافة (mtf1...) فقط — لا يتم تضمين أي رابط صريح في الكود أو الحزمة
        buildConfigField(
            "String",
            "SEALED_PORTAL_ENDPOINT",
            "\"$sealedPortalEndpoint\""
        )
        buildConfigField("String", "CANONICAL_PACKAGE_ID", "\"iq.edu.abu_edwad_baneen\"")
    }

    signingConfigs {
        val storePath = (keystoreProperties.getProperty("storeFile") ?: System.getenv("ANDROID_KEYSTORE_PATH") ?: "").trim()
        if (storePath.isNotEmpty()) {
            create("release") {
                storeFile = file(storePath)
                storePassword = keystoreProperties.getProperty("storePassword") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = keystoreProperties.getProperty("keyAlias") ?: System.getenv("ANDROID_KEY_ALIAS") ?: ""
                keyPassword = keystoreProperties.getProperty("keyPassword") ?: System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            // تشفير وتعمية الكود بالكامل وتقليص الحجم باستخدام R8 مع توقيع المتجر الرسمي إن توفر
            signingConfigs.findByName("release")?.let { signingConfig = it }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
}
