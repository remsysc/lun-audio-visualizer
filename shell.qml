import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import "lib/config.mjs" as Cfg
import "lib/maka-follower.mjs" as Maka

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
    property var makaState: Maka.createMakaState(0, 0)
    property var cursorTarget: null
    property var monitorBounds: []
    property var windowObstacles: []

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

    Process {
        id: cursorProc
        running: root.config.modules.chibi.enabled
        command: [
            "python3",
            Qt.resolvedUrl("scripts/cursor-tracker.py").toString().replace(/^file:\/\//, "")
        ]
        stdout: SplitParser {
            onRead: data => {
                const frame = Maka.parseTrackerFrame(data)
                if (frame) {
                    root.cursorTarget = { x: frame.x, y: frame.y }
                    root.monitorBounds = frame.monitors
                    root.windowObstacles = frame.windows
                }
            }
        }
    }

    FrameAnimation {
        running: root.config.modules.chibi.enabled
        onTriggered: {
            root.makaState = Maka.stepMaka(root.makaState, root.cursorTarget, frameTime, {
                size: root.config.modules.chibi.size,
                maxSpeed: root.config.modules.chibi.speed,
                monitors: root.monitorBounds,
                windows: root.windowObstacles
            })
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

    Variants {
        model: root.config.modules.chibi.enabled ? Quickshell.screens : []
        delegate: PanelWindow {
            id: makaWindow
            required property var modelData
            readonly property var projected: Maka.toMonitorLocal(
                root.makaState,
                {
                    x: modelData.x,
                    y: modelData.y,
                    width: modelData.width,
                    height: modelData.height
                },
                root.config.modules.chibi.size
            )

            screen: modelData
            WlrLayershell.layer: WlrLayer.Overlay
            WlrLayershell.namespace: "lun-maka"
            WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
            exclusionMode: ExclusionMode.Ignore
            color: "transparent"
            mask: Region {}

            anchors {
                top: true
                left: true
                right: true
                bottom: true
            }

            ChibiMaka {
                visible: makaWindow.projected.visible
                makaState: root.makaState
                character: root.config.modules.chibi.character
                size: root.config.modules.chibi.size
                spritePath: root.config.modules.chibi.sprite
                x: makaWindow.projected.localX - width * 0.5
                y: makaWindow.projected.localY - height
            }
        }
    }
}
