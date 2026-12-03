import QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import AigcService
import MaterialPanel
import GeneralBizUI

import VECreator
import FusionUI
import QtQuick.Layouts
import Purchase

OnlineResourceInfoView {
    id: root
    property AigcInfoViewModel viewModel
    baseViewModel: viewModel
    width: viewModel ? viewModel.width : 100
    height: viewModel ? viewModel.height : 100
    downloadable: false
    selectBorderVisible: false
    favbtnVisible: false
    ignoreMouseExitedHover: true
    importBtnVisible: false
    resInfoColor: "#242424"
    property bool isHovered: false

    Loader {
        id: loadingStatusLoader
        z: 300
        active: viewModel ? ((viewModel.showMaskLoading && viewModel.hovered) || viewModel.showMaskFailed)  : false
        visible: active
        asynchronous: true
        anchors.fill: parent
        sourceComponent: loadingStatusCom
    }
    
    Component {
        id: loadingStatusCom
        TemplateComponents.LoadingStatus {
            id: maskLayer
            anchors.fill: parent
            isLoading: viewModel ? viewModel.showMaskLoading : false
            isFailed: viewModel ? viewModel.showMaskFailed : false
            isDelayLoading: true
            onSignalRetry: {
                viewModel.showMaskLoading = true
                viewModel.showMaskFailed = false
            }
        }
    }

    Rectangle {
        id: maskRect
        anchors.fill: parent
        antialiasing: true
        radius: 8
        smooth: true
        visible: root.isHovered
        color: LVColor.Alpha60B

       
        //标题
        Text {
            id: titleLabel

            anchors {
                left: parent.left
                leftMargin: 12
                right: parent.right
                rightMargin: 12
                top: parent.top
                topMargin: 12
                bottom: useBtn.top
                bottomMargin: 12
            }

            font: LVFont.SubtitleSemibold12
            color: LVColor.White00
            elide: Text.ElideRight
            wrapMode: Text.Wrap
            text: root.viewModel ? root.viewModel.title : ""
            LVToolTip {
                anchors.fill: parent
                visible: titleLabel.truncated
                containsMouseArea: false
                text: titleLabel.text
            }
        }

        // 使用按钮
        LVButton {
            id: useBtn
            text: i18n.tr("pc_text_pic_template")
            height: 28
            // primary: true
            normalBackgroundColor: LVColor.Alpha20W
            pressedBackgroundColor: LVColor.Alpha20W
            anchors {
                left: parent.left
                leftMargin: 12
                right: parent.right
                rightMargin: 12
                bottom: parent.bottom
                bottomMargin: 12
            }
            border {
                width: 1
                color: Qt.rgba(255, 255, 255, 0.04)
            }
            onClicked: {
                viewModel.useTemplate()
                root.Window.window.close()
            }
        }
    }

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        propagateComposedEvents: true

        onEntered: {
            if (!viewModel.canShowDetail()) {
                return;
            }
            root.isHovered = true
        }

        onExited: {
            root.isHovered = false
        }

        onPositionChanged: {
            if (viewModel.canShowDetail()) {
                root.isHovered = true
            }
        }

        onPressed: function (mouse) {
            mouse.accepted = false;
        }
    }
}
