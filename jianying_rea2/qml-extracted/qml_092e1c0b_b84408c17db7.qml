=import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview

EMRoundedImage {
    id: root
    property string sourcePath: ""

    signal animationStarted()
    signal animationEnded()

    function runPathAnimation(startx, starty, endx, endy, cover) {
        animation.animStartX = startx
        animation.animStartY = starty
        animation.animEndX = endx
        animation.animEndY = endy
        root.sourcePath = cover
        root.opacity = 1
        animation.restart()
    }

    visible: false
    width: 24
    height: 24
    color: LVColor.Black00
    radius: 4

    contentImage: Image {
        source: root.sourcePath
        sourceSize: AppPerformanceGlobalConfig.qmlImageSourceSizeEnable
                    ? AppPerformanceGlobalConfig.imageSourceSizeForItem(this, source, 24, 24)
                    : undefined
        fillMode: Image.PreserveAspectCrop
        asynchronous: true
        cache: false
    }

    ParallelAnimation {
        id: animation
        property real animStartX: 0
        property real animStartY: 0
        property real animEndX: 0
        property real animEndY: 0
        PathAnimation {
            duration: 450
            easing.type: Easing.InOutQuad
            target: root
            path: Path {
                startX: animation.animStartX
                startY: animation.animStartY
                PathQuad {
                    x: animation.animEndX
                    y: animation.animEndY
                    controlX: 200
                    controlY: 0
                }
            }
        }

        NumberAnimation {
            target: root
            properties: "opacity"
            from: 1
            to: 0.1
            duration: 450
        }

        onStarted: {
            root.visible = true
            root.animationStarted()
        }
        onStopped: {
            root.visible = false
            root.animationEnded()
        }
    }
}
