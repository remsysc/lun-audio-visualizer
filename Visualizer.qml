import QtQuick
import Quickshell
import Quickshell.Io
import "lib/palette.mjs" as Pal
import "lib/spectrum.mjs" as Spec

Item {
    id: root

    required property var config
    property string systemWallpaperPath: ""
    readonly property string effectiveImagePath: (
        root.config.wallpaper.source === "system" && root.systemWallpaperPath.length > 0
            ? root.systemWallpaperPath
            : root.config.wallpaper.image
    )
    readonly property real flareModeValue: (
        !root.config.modules.flare.enabled ? -1.0 :
        root.config.modules.flare.style === "oshi-no-ko" ? 1.0 :
        root.config.modules.flare.style === "your-name" ? 2.0 :
        root.config.modules.flare.style === "both" ? 3.0 :
        root.config.modules.flare.style === "tiamat" ? 4.0 : 0.0
    )
    readonly property real orbModeValue: (
        !root.config.modules.orb.enabled ? -1.0 :
        root.config.modules.orb.style === "soul-evans" ? 1.0 :
        root.config.modules.orb.style === "witch-soul" ? 2.0 :
        root.config.modules.orb.style === "kishin-egg" ? 3.0 : 0.0
    )
    readonly property real particleModeValue: (
        !root.config.modules.particles.enabled ? -1.0 :
        root.config.modules.particles.style === "mini-souls" ? 1.0 :
        root.config.modules.particles.style === "ofuda" ? 2.0 :
        root.config.modules.particles.style === "petals" ? 3.0 : 0.0
    )
    readonly property bool needsSkyMask: (
        (root.config.modules.flare.enabled && root.config.modules.flare.style === "tiamat") ||
        (root.config.modules.particles.enabled && root.config.modules.particles.style !== "shards")
    )
    readonly property var cardHitTarget: musicCardLoader.item ? musicCardLoader.item.cardHitTarget : null
    readonly property int barCount: 96
    readonly property bool demoMode: Quickshell.env("LV_DEMO") === "1"

    property var spectrum: Spec.stepSpectrum(null, new Array(96).fill(0), 1 / 60)
    property real animTime: 0
    property real demoPhase: 0
    property real lastFrameMs: 0

    property string activeImageUrl: ""
    property string desiredImageUrl: ""
    property string skyMaskUrl: ""
    property bool showingA: true

    readonly property var palette: Pal.derivePalette(
        (quantizer.colors || []).map(c => ({ r: c.r, g: c.g, b: c.b })),
        root.config.layout.panels
    )

    property color edgeColor: Qt.rgba(palette.edge.r, palette.edge.g, palette.edge.b, 1)
    property color barLowColor: Qt.rgba(palette.barLow.r, palette.barLow.g, palette.barLow.b, 1)
    property color barHighColor: Qt.rgba(palette.barHigh.r, palette.barHigh.g, palette.barHigh.b, 1)
    property color gutterColor: Qt.rgba(palette.gutter.r, palette.gutter.g, palette.gutter.b, 1)
    property color flareColor: Qt.rgba(palette.flare.r, palette.flare.g, palette.flare.b, 1)
    property color orbCoreColor: Qt.rgba(palette.orbCore.r, palette.orbCore.g, palette.orbCore.b, 1)

    Behavior on edgeColor { ColorAnimation { duration: 600 } }
    Behavior on barLowColor { ColorAnimation { duration: 600 } }
    Behavior on barHighColor { ColorAnimation { duration: 600 } }
    Behavior on gutterColor { ColorAnimation { duration: 600 } }
    Behavior on flareColor { ColorAnimation { duration: 600 } }
    Behavior on orbCoreColor { ColorAnimation { duration: 600 } }

    function requestImageLoad(path) {
        if (!path || path.length === 0) {
            return
        }
        const url = path.startsWith("file://") ? path : "file://" + path
        root.desiredImageUrl = url
        if (url === root.activeImageUrl) {
            if (root.showingA) {
                imgB.source = ""
            } else {
                imgA.source = ""
            }
            return
        }
        if (root.showingA) {
            imgB.source = url
            if (imgB.status === Image.Ready) {
                root.showingA = false
                root.activeImageUrl = url
            }
        } else {
            imgA.source = url
            if (imgA.status === Image.Ready) {
                root.showingA = true
                root.activeImageUrl = url
            }
        }
    }

    function requestSkyMask(path) {
        if (!root.needsSkyMask || !path || path.length === 0) {
            root.skyMaskUrl = ""
            return
        }
        const cleanPath = path.startsWith("file://") ? path.slice(7) : path
        skyMaskProc.running = false
        skyMaskProc.command = [
            "python3",
            Qt.resolvedUrl("scripts/generate-sky-mask.py").toString().replace(/^file:\/\//, ""),
            cleanPath
        ]
        skyMaskProc.running = true
    }

    onEffectiveImagePathChanged: {
        root.requestImageLoad(root.effectiveImagePath)
        root.requestSkyMask(root.effectiveImagePath)
    }

    onNeedsSkyMaskChanged: {
        if (root.needsSkyMask) {
            root.requestSkyMask(root.effectiveImagePath)
        }
    }

    Component.onCompleted: {
        root.requestImageLoad(root.effectiveImagePath)
        root.requestSkyMask(root.effectiveImagePath)
    }

    ColorQuantizer {
        id: quantizer
        source: root.activeImageUrl
        depth: 3
        rescaleSize: 64
    }

    Item {
        id: imageStage
        anchors.fill: parent

        Image {
            id: imgA
            anchors.fill: parent
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
            sourceSize: Qt.size(Math.max(1, root.width), Math.max(1, root.height))
            opacity: root.showingA ? 1.0 : 0.0
            Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
            onStatusChanged: {
                if (status === Image.Ready && !root.showingA && source.toString() === root.desiredImageUrl && source.toString() !== root.activeImageUrl) {
                    root.showingA = true
                    root.activeImageUrl = source.toString()
                }
            }
        }

        Image {
            id: imgB
            anchors.fill: parent
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
            sourceSize: Qt.size(Math.max(1, root.width), Math.max(1, root.height))
            opacity: root.showingA ? 0.0 : 1.0
            Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
            onStatusChanged: {
                if (status === Image.Ready && root.showingA && source.toString() === root.desiredImageUrl && source.toString() !== root.activeImageUrl) {
                    root.showingA = false
                    root.activeImageUrl = source.toString()
                }
            }
        }
    }

    ShaderEffectSource {
        id: imageSource
        sourceItem: imageStage
        hideSource: true
        live: true
    }

    Item {
        id: skyMaskStage
        anchors.fill: parent

        Rectangle {
            anchors.fill: parent
            color: "white"
            visible: skyMaskImg.status !== Image.Ready
        }

        Image {
            id: skyMaskImg
            anchors.fill: parent
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
            sourceSize: Qt.size(Math.max(1, root.width), Math.max(1, root.height))
            source: root.skyMaskUrl
        }
    }

    ShaderEffectSource {
        id: skyMaskSource
        sourceItem: skyMaskStage
        hideSource: true
        live: true
    }

    Item {
        id: dataStrip
        width: root.barCount
        height: 3

        Repeater {
            model: root.barCount
            delegate: Rectangle {
                required property int index
                x: index
                y: 0
                width: 1
                height: 1
                color: {
                    const v = root.spectrum.values[index] || 0
                    return Qt.rgba(v, v, v, 1)
                }
            }
        }

        Repeater {
            model: root.barCount
            delegate: Rectangle {
                required property int index
                x: index
                y: 1
                width: 1
                height: 1
                color: {
                    const p = root.spectrum.peaks[index] || 0
                    return Qt.rgba(p, p, p, 1)
                }
            }
        }

        Repeater {
            model: 6
            delegate: Rectangle {
                required property int index
                x: index
                y: 2
                width: 1
                height: 1
                color: {
                    const tints = root.palette.tints
                    const t = tints[index % tints.length]
                    return Qt.rgba(t.r, t.g, t.b, 1)
                }
            }
        }
    }

    ShaderEffectSource {
        id: dataSource
        sourceItem: dataStrip
        hideSource: true
        live: true
        smooth: false
        textureSize: Qt.size(root.barCount, 3)
    }

    ShaderEffect {
        anchors.fill: parent
        fragmentShader: Qt.resolvedUrl("shaders/visualizer.frag.qsb")

        property variant source: imageSource
        property variant dataTex: dataSource
        property variant skyMask: skyMaskSource
        property vector2d resolution: Qt.vector2d(Math.max(1, width), Math.max(1, height))
        property real panels: root.config.layout.panels
        property real bars: root.barCount
        property real bass: root.spectrum.bass
        property real time: root.animTime
        property real intensity: root.config.layout.intensity
        property real topOffset: root.config.layout.topOffset
        property real flareMode: root.flareModeValue
        property real orbMode: root.orbModeValue
        property real particleMode: root.particleModeValue
        property real bottomBarsEnabled: root.config.modules.bottomBars.enabled ? 1.0 : 0.0
        property real topBarsEnabled: root.config.modules.topBars.enabled ? 1.0 : 0.0
        property vector2d flarePos: Qt.vector2d(root.config.modules.flare.position[0], root.config.modules.flare.position[1])
        property vector2d orbPos: Qt.vector2d(root.config.modules.orb.position[0], root.config.modules.orb.position[1])
        property color edgeColor: root.edgeColor
        property color barLow: root.barLowColor
        property color barHigh: root.barHighColor
        property color gutterColor: root.gutterColor
        property color flareColor: root.flareColor
        property color orbCoreColor: root.orbCoreColor
    }

    Loader {
        id: musicCardLoader
        active: root.config.modules.musicCard.enabled
        readonly property real panelCount: Math.max(1, root.config.layout.panels)
        readonly property real panelWidth: root.width / panelCount
        x: root.width - panelWidth
        y: root.config.layout.topOffset
        width: panelWidth
        height: Math.max(1, root.height - root.config.layout.topOffset)
        sourceComponent: Component {
            YugiohMusicCard {
                anchors.fill: parent
                bass: root.spectrum.bass
                animTime: root.animTime
                peakAvg: {
                    const peaks = root.spectrum.peaks
                    if (!peaks || peaks.length === 0) return 0
                    let sum = 0
                    for (let i = 0; i < peaks.length; i++) sum += peaks[i]
                    return sum / peaks.length
                }
            }
        }
    }

    FrameAnimation {
        running: true
        onTriggered: {
            root.animTime += frameTime
        }
    }

    Process {
        id: skyMaskProc
        running: false
        stdout: SplitParser {
            onRead: data => {
                const p = data.trim()
                if (p.length > 0) {
                    root.skyMaskUrl = p.startsWith("file://") ? p : "file://" + p
                }
            }
        }
    }

    Process {
        id: cavaProc
        running: !root.demoMode
        command: ["cava", "-p", Qt.resolvedUrl("cava.conf").toString().replace(/^file:\/\//, "")]
        stdout: SplitParser {
            onRead: data => {
                const frame = Spec.parseCavaLine(data, root.barCount)
                if (!frame) {
                    return
                }
                const now = Date.now()
                const dt = root.lastFrameMs > 0 ? Math.max(0.001, Math.min(0.25, (now - root.lastFrameMs) / 1000)) : 1 / 60
                root.lastFrameMs = now
                root.spectrum = Spec.stepSpectrum(root.spectrum, frame, dt)
            }
        }
    }

    Timer {
        interval: 16
        repeat: true
        running: root.demoMode
        onTriggered: {
            root.demoPhase += 0.06
            const bassPulse = 0.55 + 0.45 * Math.max(0, Math.sin(root.demoPhase * 1.4))
            const frame = new Array(root.barCount)
            for (let i = 0; i < root.barCount; i++) {
                const x = i / root.barCount
                const bassBump = i < 10 ? bassPulse * (1 - i / 14) : 0
                const midBump = 0.42 * Math.exp(-Math.pow((x - 0.35 - 0.15 * Math.sin(root.demoPhase * 0.7)) * 7, 2))
                const highBump = 0.36 * Math.exp(-Math.pow((x - 0.72 + 0.12 * Math.cos(root.demoPhase * 0.9)) * 8, 2))
                const ripple = 0.12 + 0.1 * Math.sin(x * 18 + root.demoPhase * 2.2)
                frame[i] = Math.max(0, Math.min(1, bassBump + midBump + highBump + ripple))
            }
            root.spectrum = Spec.stepSpectrum(root.spectrum, frame, 0.016)
        }
    }
}
