_import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import AIWriter
import GeneralBizUI
// 智能文案按钮
import VipBiz
VEFlickable {
    id: root

    property AiWriterToolBtnViewModel viewModel : AiWriterToolBtnViewModel{}
    property string pageFrom
    property Item target: null
    property int buttonRightMargin: 8
    property int buttonBottomMargin: 8
    property int labelIconWidth: 30
    property int labelIconRightMargin: 4
    property bool isFolded: false
    property bool isAiAvatar: false

    property string segmentId: ""

    signal confirmText(var text, var isAppend)  // 选择文案替换文本框文字

    Connections{
        target: viewModel
        function onSigReplaceInputText(text, isAppend){
            root.confirmText(text, isAppend)
        }
    }

    parent: target  // 设置parent使得btn跟随输入框visible变化
    z: target.z + 1
    verticalScrollbar.visible: false
    horizontalScrollbar.visible: false
    clip: true
    width: root.isFolded ? 22 : extendedBtn.contentRowImplicitWidth + 10
    height: 22
    anchors {
        // 处于父控件右下角
        right: target.right
        rightMargin: buttonRightMargin
        bottom: target.bottom
        bottomMargin: buttonBottomMargin
    }
    Behavior on width {
        PropertyAnimation {
            duration: 100
        }
    }

    Item {
        id: backgroundBlur
        visible: false
        anchors.fill: parent

        Rectangle {
            id: blurBg
            anchors.fill: parent
            color: Qt.rgba(45/255.0, 45/255.0, 56/255.0, 0.95)
            radius: 22
        }

        FastBlur {
            id: blur
            anchors.fill: blurBg
            transparentBorder: true
            source: blurBg
            radius: 20
        }
    }

    OpacityMask {
        anchors.fill: backgroundBlur
        source: backgroundBlur
        maskSource: Rectangle {
            height: blurBg.height
            width: blurBg.width
            radius: blurBg.radius
        }
    }

    LVButton {
        id: extendedBtn
        height: 22
        iconImg.height: 20
        iconImg.width: 20
        iconUrl: "qrc:/AIWriter/resources/aiwriter_icon.svg"
        labelIconImg.height: viewModel.labelIconHeight
        labelIconImg.width: viewModel.labelIconWidth
        labelIconImg.sourceSize: viewModel.labelIconSourceSize
        labelIconUrl: viewModel.labelIconUrl
        iconButtonSpace: 4
        implicitWidth: contentRowImplicitWidth + 10
        normalBackgroundColor: LVColor.Clear
        shapeRaduis: 22
        text: i18n.tr("intelligent_copyright")
        textColor: LVColor.Text_Primary
        anchors {
            left: parent.left
            leftMargin: root.isFolded ? -4 : 0
        }

        onContainsMouseChanged:{
            if(extendedBtn.containsMouse){
                root.isFolded = false;
                btnFoldTimer.stop()
            }else{
                btnFoldTimer.start()
            }
        }

        onClicked: {
            // 打开aiWriterView
            let globalPoint = root.mapToGlobal(0, 0)
            viewModel.setIsAiAvatar(root.isAiAvatar)
            viewModel.clicked(Qt.rect(globalPoint.x, globalPoint.y, root.width, root.height), segmentId, pageFrom)
            // 收起按钮
            root.isFolded = true;
            vip.trackVipFunctionDetails(vip.intelligent_text, "click")
        }
    }


    Timer {
        id: btnFoldTimer
        interval: 3000
        repeat: false
        onTriggered: {
            isFolded = true;
        }
    }

    onVisibleChanged: {
        if (visible) {
            isFolded = false;
            btnFoldTimer.start();
            vip.trackVipFunctionDetails(vip.intelligent_text, "show")
        } else {
            btnFoldTimer.stop();
        }
    }

    Component.onCompleted: {
        btnFoldTimer.start();
    }
}