plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "de.loom.shaperunner"
    compileSdk = 35

    defaultConfig {
        applicationId = "de.loom.shaperunner"
        minSdk = 26
        targetSdk = 35
        versionCode = 37
        versionName = "3.27"
    }

    // Fester Signaturschlüssel (nicht im Repository): nötig, damit Updates über bestehende Installationen passen
    val arcadeKey = rootProject.file("keystore/arcade.keystore")
    if (arcadeKey.exists()) {
        signingConfigs.getByName("debug") {
            storeFile = arcadeKey
            storePassword = "android"; keyAlias = "androiddebugkey"; keyPassword = "android"
        }
    }

    buildFeatures { buildConfig = true }

    flavorDimensions += "sprache"
    productFlavors {
        create("standard") {
            dimension = "sprache"
            buildConfigField("String", "READ_LANG", "\"\"")
            buildConfigField("int", "READ_SENTENCES", "0")
            buildConfigField("boolean", "TEST_BUTTON", "true")
            resValue("string", "app_name", "Joyplosion Arcade")
        }
        create("deutsch") {
            dimension = "sprache"
            applicationIdSuffix = ".de"
            versionNameSuffix = "-de"
            buildConfigField("String", "READ_LANG", "\"de\"")
            buildConfigField("int", "READ_SENTENCES", "1")
            buildConfigField("boolean", "TEST_BUTTON", "false")
            resValue("string", "app_name", "Joyplosion Arcade DE")
        }
        create("english") {
            dimension = "sprache"
            applicationIdSuffix = ".en"
            versionNameSuffix = "-en"
            buildConfigField("String", "READ_LANG", "\"en\"")
            buildConfigField("int", "READ_SENTENCES", "2")
            buildConfigField("boolean", "TEST_BUTTON", "false")
            resValue("string", "app_name", "Joyplosion Arcade EN")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Für eine einfache Installation wird auch der Release-Build mit dem Debug-Schlüssel signiert.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
