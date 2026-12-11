import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import "lib/config.mjs" as Cfg

ShellRoot {
    id: root

    readonly property string xdgConfig: Quickshell.env("XDG_CONFIG_HOME")
    readonly property string configBase: xdgConfig && xdgConfig.length > 0
        ? xdgConfig
        : Quickshell.env("HOME") + "/.config"
    readonly property string configPath: configBase + "/lun-visualizer/config.json"
    readonly property string iiConfigPath: configBase + "/illogical-impulse/config.json"

    property var config: Cfg.normalizeConfig(null, null)
    property string systemWallpaperPath: ""

    function tryParse(rawText) {
        if (!rawText || rawText.trim().length === 0) {
            return null
        }
        try {
            return JSON.parse(rawText)
        } catch (e) {
            return null
        }
    }

    function extractSystemWallpaper(parsed) {
        if (!parsed || typeof parsed !== "object") {
            return ""
        }
        const bg = parsed.background
        if (!bg || typeof bg !== "object" || typeof bg.wallpaperPath !== "string") {
            return ""
        }
        const wp = bg.wallpaperPath.trim()
        if (wp.startsWith("~/")) {
            return Quickshell.env("HOME") + wp.slice(1)
        }
        return wp
    }

    FileView {
        id: configFile
        path: root.configPath
        watchChanges: true
        onFileChanged: reload()
        onLoaded: {
            root.config = Cfg.normalizeConfig(root.tryParse(text()), root.config)
        }
        onLoadFailed: {
            root.config = Cfg.normalizeConfig(null, root.config)
        }
    }

    FileView {
        id: iiConfigFile
        path: root.iiConfigPath
        watchChanges: true
        onFileChanged: reload()
        onLoaded: {
            const wp = root.extractSystemWallpaper(root.tryParse(text()))
            if (wp.length > 0) {
                root.systemWallpaperPath = wp
            }
        }
    }

    Variants {
        model: {
            const target = root.config.screen
            if (target === "all") {
                return Quickshell.screens
            }
            if (target === "auto") {
                return Quickshell.screens.slice(0, 1)
            }
            return Quickshell.screens.filter(s => s.name === target)
        }
        delegate: PanelWindow {
            id: panelWindow
            required property var modelData
            readonly property bool isFull: root.config.geometry === "full"

            screen: modelData
            WlrLayershell.layer: WlrLayer.Bottom
            WlrLayershell.namespace: "lun-visualizer"
            WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
            exclusionMode: ExclusionMode.Ignore
            color: "black"
            mask: Region {
                item: visualizer.cardHitTarget
            }

            anchors {
                top: true
                left: true
                right: isFull
                bottom: isFull
            }

            margins {
                left: isFull ? 0 : root.config.geometry.x
                top: isFull ? 0 : root.config.geometry.y
            }

            implicitWidth: isFull ? 0 : root.config.geometry.width
            implicitHeight: isFull ? 0 : root.config.geometry.height

            Visualizer {
                id: visualizer
                anchors.fill: parent
                config: root.config
                systemWallpaperPath: root.systemWallpaperPath
            }
        }
    }
}
