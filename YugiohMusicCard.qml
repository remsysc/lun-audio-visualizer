import QtQuick
import Quickshell.Services.Mpris
import "lib/yugioh-card.mjs" as Card
import "lib/lyrics.mjs" as Lyrics

Item {
    id: cardRoot

    property real bass: 0
    property real peakAvg: 0
    property real animTime: 0
    property int posTick: 0
    property int variantOffset: 0

    property bool flipped: false
    property real flipAngle: flipped ? 180 : 0
    readonly property bool showingBack: flipAngle >= 90
    property bool lyricsRevealed: false
    property string lastTrackKey: ""

    property string lyricsTrackKey: ""
    property string lyricsStatus: "idle"
    property bool lyricsSynced: false
    property var lyricLines: []
    property int fetchGeneration: 0

    property real targetTiltX: 0
    property real targetTiltY: 0
    property real tiltX: targetTiltX
    property real tiltY: targetTiltY
    property real targetOffsetX: 0
    property real targetOffsetY: 0
    property real offsetX: targetOffsetX
    property real offsetY: targetOffsetY
    property bool hovered: false
    property bool dragging: false
    property real pressStartX: 0
    property real pressStartY: 0

    readonly property alias cardHitTarget: cardHitArea

    Behavior on flipAngle { NumberAnimation { duration: 680; easing.type: Easing.InOutCubic } }
    Behavior on tiltX { SpringAnimation { spring: 3.8; damping: 0.32; mass: 0.8 } }
    Behavior on tiltY { SpringAnimation { spring: 3.8; damping: 0.32; mass: 0.8 } }
    Behavior on offsetX { SpringAnimation { spring: 3.4; damping: 0.34; mass: 0.9 } }
    Behavior on offsetY { SpringAnimation { spring: 3.4; damping: 0.34; mass: 0.9 } }

    readonly property var activePlayer: Card.selectActivePlayer(Mpris.players.values)
    readonly property var model: {
        const _tick = cardRoot.posTick
        return Card.buildCardModel(cardRoot.activePlayer, cardRoot.bass, cardRoot.peakAvg, cardRoot.variantOffset)
    }
    readonly property string activeTrackKey: activePlayer ? (model.title + "|" + model.artist) : ""
    readonly property int activeLyricIndex: {
        const _tick = cardRoot.posTick
        if (!cardRoot.activePlayer || !cardRoot.lyricsSynced) {
            return -1
        }
        return Lyrics.findActiveLyricIndex(cardRoot.lyricLines, cardRoot.activePlayer.position)
    }
    readonly property var lyricWindow: Lyrics.getLyricWindow(
        cardRoot.lyricLines,
        cardRoot.activeLyricIndex,
        cardRoot.lyricsSynced,
        cardRoot.model.progress
    )

    readonly property real maxW: Math.min(width * 0.84, 340)
    readonly property real maxH: Math.min(height * 0.62, 510)
    readonly property real cardW: Math.min(maxW, maxH * (59.0 / 86.0))
    readonly property real cardH: cardW * (86.0 / 59.0)
    readonly property real baseCardW: Math.max(160, cardW)
    readonly property real baseCardH: Math.max(230, cardH)
    readonly property real baseCardX: (width - baseCardW) * 0.5
    readonly property real baseCardY: Math.max(12, (height - baseCardH) * 0.44)
    readonly property real midFlipLift: 0.06 * Math.sin(flipAngle * Math.PI / 180.0)

    function requestJson(url, gen, onSuccess, onMiss) {
        const xhr = new XMLHttpRequest()
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== XMLHttpRequest.DONE) {
                return
            }
            if (gen !== cardRoot.fetchGeneration) {
                return
            }
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    const parsed = JSON.parse(xhr.responseText)
                    onSuccess(parsed)
                    return
                } catch (e) {
                }
            }
            onMiss()
        }
        xhr.open("GET", url)
        xhr.send()
    }

    function fetchLyricsForCurrentTrack() {
        const key = cardRoot.activeTrackKey
        if (!cardRoot.activePlayer || key.length === 0) {
            cardRoot.lyricsTrackKey = ""
            cardRoot.lyricsStatus = "empty"
            cardRoot.lyricsSynced = false
            cardRoot.lyricLines = []
            return
        }
        if (key === cardRoot.lyricsTrackKey && (cardRoot.lyricsStatus === "ready" || cardRoot.lyricsStatus === "loading")) {
            return
        }
        cardRoot.lyricsTrackKey = key
        cardRoot.lyricsStatus = "loading"
        cardRoot.lyricsSynced = false
        cardRoot.lyricLines = []
        cardRoot.fetchGeneration += 1
        const gen = cardRoot.fetchGeneration
        const artist = cardRoot.model.artist
        const title = cardRoot.model.title
        const album = cardRoot.model.album
        const duration = cardRoot.activePlayer.length

        const applyPayload = function (payload, allowFallback) {
            const picked = Lyrics.pickBestLyricResult(payload)
            if (picked.lines.length > 0) {
                cardRoot.lyricsSynced = picked.synced
                cardRoot.lyricLines = picked.lines
                cardRoot.lyricsStatus = "ready"
                return
            }
            if (allowFallback) {
                const searchUrl = Lyrics.buildLrclibSearchUrl(artist, title)
                cardRoot.requestJson(
                    searchUrl,
                    gen,
                    function (searchPayload) { applyPayload(searchPayload, false) },
                    function () { cardRoot.lyricsStatus = "empty" }
                )
            } else {
                cardRoot.lyricsStatus = "empty"
            }
        }

        const getUrl = Lyrics.buildLrclibGetUrl(artist, title, album, duration)
        cardRoot.requestJson(
            getUrl,
            gen,
            function (payload) { applyPayload(payload, true) },
            function () {
                const searchUrl = Lyrics.buildLrclibSearchUrl(artist, title)
                cardRoot.requestJson(
                    searchUrl,
                    gen,
                    function (searchPayload) { applyPayload(searchPayload, false) },
                    function () { cardRoot.lyricsStatus = "empty" }
                )
            }
        )
    }

    onFlippedChanged: {
        if (flipped) {
            cardRoot.lyricsRevealed = false
            cardRoot.fetchLyricsForCurrentTrack()
            lyricsDelayTimer.restart()
        } else {
            lyricsDelayTimer.stop()
            cardRoot.lyricsRevealed = false
        }
    }

    onActiveTrackKeyChanged: {
        const prev = cardRoot.lastTrackKey
        cardRoot.lastTrackKey = activeTrackKey
        const trackSwitched = prev.length > 0 && activeTrackKey.length > 0 && prev !== activeTrackKey
        if (trackSwitched && (cardRoot.flipped || trackChangeReflipTimer.running)) {
            cardRoot.fetchLyricsForCurrentTrack()
            cardRoot.flipped = false
            trackChangeReflipTimer.restart()
        } else if (activeTrackKey !== cardRoot.lyricsTrackKey) {
            cardRoot.lyricsTrackKey = ""
            cardRoot.lyricsStatus = "idle"
            cardRoot.lyricLines = []
        }
    }



    Timer {
        id: trackChangeReflipTimer
        interval: 2000
        repeat: false
        onTriggered: {
            cardRoot.flipped = true
        }
    }

    Timer {
        id: lyricsDelayTimer
        interval: 950
        repeat: false
        onTriggered: {
            if (cardRoot.flipped) {
                cardRoot.lyricsRevealed = true
            }
        }
    }

    Timer {
        interval: 500
        repeat: true
        running: cardRoot.activePlayer !== null && cardRoot.activePlayer.isPlaying
        onTriggered: {
            if (cardRoot.activePlayer) {
                cardRoot.activePlayer.positionChanged()
            }
            cardRoot.posTick += 1
        }
    }

    SequentialAnimation {
        id: inspectFlourish
        NumberAnimation { target: cardRoot; property: "targetTiltX"; to: 0.95; duration: 150; easing.type: Easing.OutQuad }
        NumberAnimation { target: cardRoot; property: "targetTiltY"; to: -0.65; duration: 150; easing.type: Easing.InOutQuad }
        NumberAnimation { target: cardRoot; property: "targetTiltX"; to: -0.90; duration: 240; easing.type: Easing.InOutQuad }
        NumberAnimation { target: cardRoot; property: "targetTiltY"; to: 0.55; duration: 180; easing.type: Easing.InOutQuad }
        ParallelAnimation {
            NumberAnimation { target: cardRoot; property: "targetTiltX"; to: 0.0; duration: 240; easing.type: Easing.OutQuad }
            NumberAnimation { target: cardRoot; property: "targetTiltY"; to: 0.0; duration: 240; easing.type: Easing.OutQuad }
        }
    }

    Item {
        id: cardFrame
        width: cardRoot.baseCardW
        height: cardRoot.baseCardH
        x: cardRoot.baseCardX + cardRoot.offsetX
        y: cardRoot.baseCardY + cardRoot.offsetY
        scale: (cardRoot.dragging ? 1.055 : (cardRoot.hovered ? 1.025 : 1.0)) + cardRoot.midFlipLift

        Behavior on scale { SpringAnimation { spring: 4.0; damping: 0.35 } }

        transform: [
            Rotation {
                origin.x: cardFrame.width * 0.5
                origin.y: cardFrame.height * 0.5
                axis { x: 0; y: 1; z: 0 }
                angle: cardRoot.flipAngle + cardRoot.tiltX * (cardRoot.dragging ? 24 : 16)
            },
            Rotation {
                origin.x: cardFrame.width * 0.5
                origin.y: cardFrame.height * 0.5
                axis { x: 1; y: 0; z: 0 }
                angle: -cardRoot.tiltY * (cardRoot.dragging ? 22 : 14)
            }
        ]

        Item {
            id: frontFace
            anchors.fill: parent
            visible: !cardRoot.showingBack

            Rectangle {
                anchors.fill: parent
                radius: 6
                color: "#0e111a"
                clip: true

                Image {
                    id: fullBleedArt
                    anchors.fill: parent
                    source: cardRoot.model.artUrl
                    fillMode: Image.PreserveAspectCrop
                    asynchronous: true
                    smooth: true
                    visible: status === Image.Ready
                }

                Rectangle {
                    anchors.fill: parent
                    visible: fullBleedArt.status !== Image.Ready
                    gradient: Gradient {
                        GradientStop { position: 0.0; color: "#1c2541" }
                        GradientStop { position: 0.5; color: "#0b132b" }
                        GradientStop { position: 1.0; color: "#3a506b" }
                    }
                    Text {
                        anchors.centerIn: parent
                        text: "\u266B"
                        color: cardRoot.model.rarity.borderTrim
                        font.pixelSize: Math.max(48, Math.round(cardFrame.width * 0.32))
                        opacity: 0.55
                    }
                }

                Rectangle {
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.top: parent.top
                    height: parent.height * 0.24
                    gradient: Gradient {
                        GradientStop { position: 0.0; color: "#99050812" }
                        GradientStop { position: 1.0; color: "#00050812" }
                    }
                }

                Rectangle {
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.bottom: parent.bottom
                    height: parent.height * 0.34
                    gradient: Gradient {
                        GradientStop { position: 0.0; color: "#00050812" }
                        GradientStop { position: 1.0; color: "#a8050812" }
                    }
                }

                ShaderEffect {
                    id: overFrameFoil
                    anchors.fill: parent
                    fragmentShader: Qt.resolvedUrl("shaders/card-foil.frag.qsb")
                    property real time: cardRoot.animTime
                    property real bass: cardRoot.bass
                    property real pattern: cardRoot.model.rarity.pattern
                    property real borderStyle: cardRoot.model.rarity.borderStyle
                    property vector4d accent: Qt.vector4d(
                        cardRoot.model.rarity.accent[0],
                        cardRoot.model.rarity.accent[1],
                        cardRoot.model.rarity.accent[2],
                        cardRoot.model.rarity.accent[3]
                    )
                    property vector2d tilt: Qt.vector2d(cardRoot.tiltX, cardRoot.tiltY)
                }

                Item {
                    id: faHeader
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.top: parent.top
                    anchors.leftMargin: Math.round(cardFrame.width * 0.075)
                    anchors.rightMargin: Math.round(cardFrame.width * 0.068)
                    anchors.topMargin: Math.round(cardFrame.height * 0.052)
                    height: Math.max(28, Math.round(cardFrame.height * 0.076))

                    Text {
                        anchors.left: faTitle.left
                        anchors.right: faTitle.right
                        anchors.verticalCenter: faTitle.verticalCenter
                        anchors.horizontalCenterOffset: 1
                        anchors.verticalCenterOffset: 1.5
                        text: cardRoot.model.title
                        color: cardRoot.model.rarity.titleShadow
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: faTitle.font.pixelSize
                        elide: Text.ElideRight
                        maximumLineCount: 1
                    }

                    Text {
                        id: faTitle
                        anchors.left: parent.left
                        anchors.right: faOrb.left
                        anchors.rightMargin: 6
                        anchors.verticalCenter: parent.verticalCenter
                        text: cardRoot.model.title
                        color: cardRoot.model.rarity.titleColor
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: Math.max(12, Math.round(faHeader.height * 0.54))
                        elide: Text.ElideRight
                        maximumLineCount: 1
                    }

                    Rectangle {
                        id: faOrb
                        width: Math.max(24, faHeader.height - 2)
                        height: width
                        radius: width / 2
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        border.color: "#fff5c8"
                        border.width: 1.6

                        gradient: Gradient {
                            GradientStop {
                                position: 0.0
                                color: Qt.lighter(cardRoot.model.style.attrBg, 1.35)
                            }
                            GradientStop {
                                position: 1.0
                                color: Qt.darker(cardRoot.model.style.attrBg, 1.35)
                            }
                        }

                        Text {
                            anchors.centerIn: parent
                            text: cardRoot.model.style.attrSymbol
                            color: "#ffffff"
                            font.family: "Noto Serif"
                            font.bold: true
                            font.pixelSize: Math.max(11, Math.round(faOrb.width * 0.55))
                        }
                    }
                }

                Row {
                    id: faStars
                    anchors.right: faHeader.right
                    anchors.top: faHeader.bottom
                    anchors.topMargin: 3
                    spacing: Math.max(2, Math.round(cardFrame.width * 0.01))
                    height: Math.max(14, Math.round(cardFrame.height * 0.036))

                    Repeater {
                        model: cardRoot.model.level
                        delegate: Rectangle {
                            width: faStars.height
                            height: faStars.height
                            radius: width / 2
                            border.color: "#ffe999"
                            border.width: 1.2

                            gradient: Gradient {
                                GradientStop { position: 0.0; color: "#ff7e29" }
                                GradientStop { position: 1.0; color: "#a82008" }
                            }

                            Text {
                                anchors.centerIn: parent
                                text: "\u2605"
                                color: "#fff8c4"
                                font.pixelSize: Math.max(9, Math.round(parent.width * 0.72))
                            }
                        }
                    }
                }

                Row {
                    anchors.left: faLoreBox.left
                    anchors.right: faLoreBox.right
                    anchors.bottom: faLoreBox.top
                    anchors.bottomMargin: 2
                    height: 12

                    Text {
                        width: parent.width * 0.55
                        text: cardRoot.model.rarity.label
                        color: cardRoot.model.rarity.titleColor
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: 8
                        style: Text.Outline
                        styleColor: "#cc000000"
                    }

                    Text {
                        width: parent.width * 0.45
                        text: cardRoot.model.setCode
                        color: cardRoot.model.rarity.titleColor
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: 8
                        horizontalAlignment: Text.AlignRight
                        style: Text.Outline
                        styleColor: "#cc000000"
                    }
                }

                Rectangle {
                    id: faLoreBox
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.bottom: faFooter.top
                    anchors.leftMargin: Math.round(cardFrame.width * 0.068)
                    anchors.rightMargin: Math.round(cardFrame.width * 0.068)
                    anchors.bottomMargin: 4
                    height: Math.max(82, Math.round(cardFrame.height * 0.215))
                    radius: 3
                    color: cardRoot.model.rarity.loreBg
                    border.color: cardRoot.model.rarity.loreBorder
                    border.width: 2

                    Rectangle {
                        anchors.fill: parent
                        anchors.margins: 2
                        color: "transparent"
                        border.color: cardRoot.model.rarity.loreInnerBorder
                        border.width: 1
                    }

                    Column {
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.top: parent.top
                        anchors.bottom: faProgressRow.top
                        anchors.leftMargin: 7
                        anchors.rightMargin: 7
                        anchors.topMargin: 5
                        anchors.bottomMargin: 2
                        spacing: 2
                        clip: true

                        Text {
                            width: parent.width
                            text: cardRoot.model.typeLine
                            color: cardRoot.model.rarity.loreTextColor
                            font.family: "Noto Serif"
                            font.bold: true
                            font.pixelSize: Math.max(9, Math.round(cardFrame.width * 0.036))
                            elide: Text.ElideRight
                        }

                        Text {
                            width: parent.width
                            text: cardRoot.model.loreText
                            color: cardRoot.model.rarity.loreSubColor
                            font.family: "Noto Serif"
                            font.italic: true
                            font.pixelSize: Math.max(9, Math.round(cardFrame.width * 0.031))
                            wrapMode: Text.WordWrap
                            maximumLineCount: 2
                            elide: Text.ElideRight
                        }
                    }

                    Item {
                        id: faProgressRow
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.leftMargin: 7
                        anchors.rightMargin: 7
                        anchors.bottom: faStatsDivider.top
                        anchors.bottomMargin: 4
                        height: 12

                        Rectangle {
                            anchors.left: parent.left
                            anchors.right: faTimeLabel.left
                            anchors.rightMargin: 6
                            anchors.verticalCenter: parent.verticalCenter
                            height: 4
                            radius: 2
                            color: cardRoot.model.rarity.progressTrackColor

                            Rectangle {
                                width: Math.round(parent.width * cardRoot.model.progress)
                                height: parent.height
                                radius: 2
                                gradient: Gradient {
                                    orientation: Gradient.Horizontal
                                    GradientStop { position: 0.0; color: cardRoot.model.rarity.progressStart }
                                    GradientStop { position: 1.0; color: cardRoot.model.rarity.progressEnd }
                                }
                            }
                        }

                        Text {
                            id: faTimeLabel
                            anchors.right: parent.right
                            anchors.verticalCenter: parent.verticalCenter
                            text: cardRoot.model.hasLength
                                ? (cardRoot.model.positionText + " / " + cardRoot.model.lengthText)
                                : cardRoot.model.positionText
                            color: cardRoot.model.rarity.loreSubColor
                            font.family: "Noto Serif"
                            font.bold: true
                            font.pixelSize: Math.max(8, Math.round(cardFrame.width * 0.028))
                        }
                    }

                    Rectangle {
                        id: faStatsDivider
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.leftMargin: 7
                        anchors.rightMargin: 7
                        anchors.bottom: faStatsText.top
                        anchors.bottomMargin: 2
                        height: 1
                        color: cardRoot.model.rarity.loreInnerBorder
                    }

                    Text {
                        id: faStatsText
                        anchors.right: parent.right
                        anchors.rightMargin: 7
                        anchors.bottom: parent.bottom
                        anchors.bottomMargin: 4
                        text: "ATK/" + cardRoot.model.atk + "  DEF/" + cardRoot.model.def
                        color: cardRoot.model.rarity.loreStatColor
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: Math.max(10, Math.round(cardFrame.width * 0.038))
                    }
                }

                Item {
                    id: faFooter
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.bottom: parent.bottom
                    anchors.leftMargin: Math.round(cardFrame.width * 0.068)
                    anchors.rightMargin: Math.round(cardFrame.width * 0.068)
                    anchors.bottomMargin: Math.round(cardFrame.height * 0.045)
                    height: 14

                    Rectangle {
                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        width: editionLbl.implicitWidth + 10
                        height: 13
                        radius: 2
                        color: "#dd090c14"
                        border.color: cardRoot.model.rarity.borderTrim
                        border.width: 1

                        Text {
                            id: editionLbl
                            anchors.centerIn: parent
                            text: cardRoot.model.editionTag
                            color: "#fff6cc"
                            font.family: "Noto Serif"
                            font.bold: true
                            font.pixelSize: 8
                        }
                    }

                    Text {
                        anchors.right: faHoloStamp.left
                        anchors.rightMargin: 6
                        anchors.verticalCenter: parent.verticalCenter
                        text: cardRoot.model.serial + "  LUN-AUDIO"
                        color: "#f2f6ff"
                        font.family: "Noto Serif"
                        font.bold: true
                        font.pixelSize: 8
                        style: Text.Outline
                        styleColor: "#cc000000"
                    }

                    Rectangle {
                        id: faHoloStamp
                        width: 12
                        height: 12
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        border.color: "#fff1b0"
                        border.width: 1

                        gradient: Gradient {
                            GradientStop {
                                position: 0.0
                                color: Qt.rgba(0.98, 0.92, 0.62 + 0.30 * Math.abs(Math.sin(cardRoot.animTime * 1.8)), 1.0)
                            }
                            GradientStop {
                                position: 0.5
                                color: Qt.rgba(0.70 + 0.25 * Math.abs(Math.cos(cardRoot.animTime * 1.5)), 0.86, 0.96, 1.0)
                            }
                            GradientStop {
                                position: 1.0
                                color: "#d4a238"
                            }
                        }
                    }
                }
            }
        }

        Item {
            id: backFace
            anchors.fill: parent
            visible: cardRoot.showingBack

            transform: Rotation {
                origin.x: cardFrame.width * 0.5
                origin.y: cardFrame.height * 0.5
                axis { x: 0; y: 1; z: 0 }
                angle: 180
            }

            Rectangle {
                id: backOuter
                anchors.fill: parent
                radius: 7
                color: "#1a0d06"
                clip: true

                ShaderEffect {
                    id: authenticBackShader
                    anchors.fill: parent
                    fragmentShader: Qt.resolvedUrl("shaders/card-back.frag.qsb")
                    property real time: cardRoot.animTime
                    property real bass: cardRoot.bass
                    property vector2d tilt: Qt.vector2d(-cardRoot.tiltX, cardRoot.tiltY)
                }

                Item {
                    id: lyricsPopup
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    anchors.leftMargin: Math.round(cardFrame.width * 0.09)
                    anchors.rightMargin: Math.round(cardFrame.width * 0.09)
                    height: Math.round(cardFrame.height * 0.58)
                    opacity: cardRoot.lyricsRevealed ? 1.0 : 0.0
                    scale: cardRoot.lyricsRevealed ? 1.0 : 0.92
                    visible: opacity > 0.01

                    Behavior on opacity { NumberAnimation { duration: 380; easing.type: Easing.OutCubic } }
                    Behavior on scale { NumberAnimation { duration: 380; easing.type: Easing.OutCubic } }

                    transform: Translate {
                        y: cardRoot.lyricsRevealed ? 0 : 18
                        Behavior on y { NumberAnimation { duration: 380; easing.type: Easing.OutCubic } }
                    }

                    Column {
                        anchors.centerIn: parent
                        width: parent.width
                        spacing: 14
                        visible: cardRoot.lyricsStatus === "ready" && cardRoot.lyricLines.length > 0

                        Text {
                            width: parent.width
                            text: cardRoot.lyricWindow.prev
                            horizontalAlignment: Text.AlignHCenter
                            wrapMode: Text.WordWrap
                            maximumLineCount: 2
                            elide: Text.ElideRight
                            font.family: "Noto Serif"
                            font.pixelSize: 13
                            color: "#b8e0d2ba"
                            style: Text.Outline
                            styleColor: "#dd060302"
                        }

                        Text {
                            width: parent.width
                            text: cardRoot.lyricWindow.current
                            horizontalAlignment: Text.AlignHCenter
                            wrapMode: Text.WordWrap
                            maximumLineCount: 3
                            elide: Text.ElideRight
                            font.family: "Noto Serif"
                            font.bold: true
                            font.pixelSize: 18
                            color: "#fff5bd"
                            style: Text.Outline
                            styleColor: "#ee060302"
                        }

                        Text {
                            width: parent.width
                            text: cardRoot.lyricWindow.next
                            horizontalAlignment: Text.AlignHCenter
                            wrapMode: Text.WordWrap
                            maximumLineCount: 2
                            elide: Text.ElideRight
                            font.family: "Noto Serif"
                            font.pixelSize: 13
                            color: "#b8e0d2ba"
                            style: Text.Outline
                            styleColor: "#dd060302"
                        }
                    }

                    Text {
                        anchors.centerIn: parent
                        width: parent.width
                        horizontalAlignment: Text.AlignHCenter
                        wrapMode: Text.WordWrap
                        visible: cardRoot.lyricsStatus !== "ready" || cardRoot.lyricLines.length === 0
                        text: cardRoot.lyricsStatus === "loading"
                            ? "Summoning lyrics..."
                            : "No lyrics found for this track."
                        color: "#e6d6b8"
                        font.family: "Noto Serif"
                        font.italic: true
                        font.pixelSize: 14
                        style: Text.Outline
                        styleColor: "#dd060302"
                    }
                }
            }
        }
    }

    Item {
        id: cardHitArea
        z: 10
        x: cardRoot.baseCardX - 16
        y: cardRoot.baseCardY - 16
        width: cardRoot.baseCardW + 32
        height: cardRoot.baseCardH + 32

        MouseArea {
            id: cardMouse
            anchors.fill: parent
            hoverEnabled: true
            acceptedButtons: Qt.LeftButton | Qt.RightButton
            cursorShape: cardRoot.dragging ? Qt.ClosedHandCursor : Qt.PointingHandCursor

            onEntered: {
                cardRoot.hovered = true
            }
            onExited: {
                cardRoot.hovered = false
                if (!cardRoot.dragging && !inspectFlourish.running) {
                    cardRoot.targetTiltX = 0
                    cardRoot.targetTiltY = 0
                }
            }

            onPressed: mouse => {
                if (mouse.button === Qt.RightButton) {
                    cardRoot.variantOffset += 1
                    inspectFlourish.restart()
                    return
                }
                inspectFlourish.stop()
                cardRoot.dragging = true
                cardRoot.pressStartX = mouse.x
                cardRoot.pressStartY = mouse.y
                cardRoot.targetTiltX = Math.max(-1, Math.min(1, (mouse.x / Math.max(1, width)) * 2 - 1))
                cardRoot.targetTiltY = Math.max(-1, Math.min(1, (mouse.y / Math.max(1, height)) * 2 - 1))
            }
            onPositionChanged: mouse => {
                if (cardRoot.dragging) {
                    const dx = mouse.x - cardRoot.pressStartX
                    const dy = mouse.y - cardRoot.pressStartY
                    cardRoot.targetOffsetX = Math.max(-32, Math.min(32, dx * 0.45))
                    cardRoot.targetOffsetY = Math.max(-32, Math.min(32, dy * 0.45))
                    cardRoot.targetTiltX = Math.max(-1.2, Math.min(1.2, dx / 75.0))
                    cardRoot.targetTiltY = Math.max(-1.2, Math.min(1.2, dy / 75.0))
                } else if (containsMouse) {
                    cardRoot.targetTiltX = Math.max(-1, Math.min(1, (mouse.x / Math.max(1, width)) * 2 - 1))
                    cardRoot.targetTiltY = Math.max(-1, Math.min(1, (mouse.y / Math.max(1, height)) * 2 - 1))
                }
            }
            onReleased: mouse => {
                if (mouse.button === Qt.RightButton) {
                    return
                }
                const moved = Math.hypot(mouse.x - cardRoot.pressStartX, mouse.y - cardRoot.pressStartY)
                cardRoot.dragging = false
                cardRoot.targetOffsetX = 0
                cardRoot.targetOffsetY = 0
                if (moved < 6) {
                    trackChangeReflipTimer.stop()
                    cardRoot.targetTiltX = 0
                    cardRoot.targetTiltY = 0
                    cardRoot.flipped = !cardRoot.flipped
                } else if (!containsMouse) {
                    cardRoot.targetTiltX = 0
                    cardRoot.targetTiltY = 0
                }
            }
            onCanceled: {
                cardRoot.dragging = false
                cardRoot.targetOffsetX = 0
                cardRoot.targetOffsetY = 0
                cardRoot.targetTiltX = 0
                cardRoot.targetTiltY = 0
            }
        }
    }
}
