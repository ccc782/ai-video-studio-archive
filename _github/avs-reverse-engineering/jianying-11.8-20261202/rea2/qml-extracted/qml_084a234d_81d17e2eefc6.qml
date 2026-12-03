import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import GeneralBizUI
import FusionUI

import VECreator
import TimeLine
LVPopupWindow {
    property color popupColor: LVColor.Black1
    id: keyframeEditDialog
    width: 80
    height: 38 + triangleHeight
    isVisibleWhenClicked: false

    Shortcut {
        sequences: ["enter", "return"]

        onActivated: {
            saveInfo();
        }
    }

    Shortcut {
        sequence: "esc"
        onActivated: {
            keyframeEditDialog.close()
        }
    }

    property int triangleHeight : 6
    property int triangleWidth : 12
    property KeyFrameValueEditVideoModel viewModel: null

    Connections {
        target: root.viewModel

        function onKeyframe_valueChanged() {
            pathEdit.text = viewModel.keyframe_value
        }
    }

    onVisibleChanged: {
        pathEdit.forceActiveFocus()
    }
    Canvas {
        id: canvas
        width: 12
        height: 6
        z : 2
        x: viewModel.win_width / 2 - width / 2
        y: viewModel.win_height - height / 2 + 2
        anchors.topMargin : -1
        visible: true
        onPaint: {
            var ctx = getContext("2d");
            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.lineTo(triangleWidth,0);
            ctx.lineTo(triangleWidth / 2,triangleHeight);
            ctx.closePath();
            ctx.fillStyle = popupColor;
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.lineTo(triangleWidth /2 ,triangleHeight);
            ctx.strokeStyle = LVColor.Black5;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(triangleWidth,0);
            ctx.lineTo(triangleWidth /2,triangleHeight);
            ctx.stroke();
        }
    }

    Rectangle{
        id:scaleItem
        width: keyframeEditDialog.width
        height: keyframeEditDialog.height - triangleHeight
        color: popupColor
        border.color: LVColor.White1
        radius: 8
        z: 1

        Rectangle {
            id: columnRect1
            height: 22
            radius: 4
            color: LVColor.Black5
            border.color: LVColor.Black5
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.leftMargin: 8
            anchors.rightMargin: 8
            anchors.topMargin: 8
            anchors.bottomMargin: 14

            VETextInput {
                id: pathEdit
                font: LVFont.ButtonSemibold11
                anchors.fill: parent
                anchors.leftMargin: 6
                anchors.rightMargin: 6
                verticalAlignment: Qt.AlignVCenter
                maximumLength: 40
                color: LVColor.White0_Text_Primary
                selectedTextColor: LVColor.Indigo0
                selectionColor: LVColor.White0_Text_Primary
                selectByMouse: true
                clip: true
                renderType: Text.QtRendering
                text: viewModel.keyframe_value
                Component.onCompleted: {
                }
                KeyNavigation.backtab: pathEdit
                KeyNavigation.priority: KeyNavigation.BeforeItem
                // 只能输入符号:和数字
                validator: RegularExpressionValidator { regularExpression: /^[-0-9]*(\.[0-9]*)?(:[0-9]*(\.[0-9]*)?)?$/ }
                Keys.onPressed: {
                    if(LVSystemInfo.isOhos){
                        if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
                            saveInfo();
                        }
                    }
                }
            }
        }
    }

    function dbToVol(db) {
        if (isNaN(db)) {
            return 0;
        }
        if (db <= -60) {
            return 0;  // 最小值为 -60dB
        } else if (db >= 20) {
            return 10;  // 限制最大值为 20dB
        }
        db = Number(db.toFixed(1));
        return Math.pow(10, db / 20);
    }

    function saveInfo() {
        console.log("saveInfo, textValue:", pathEdit.text)
        let textValue = pathEdit.text.trim();
        if (textValue.toLowerCase().endsWith("db")) {
            textValue = textValue.slice(0, -2).trim(); // 去掉 "dB" 后缀
        }

        let _nNum = Number(textValue)
        if (viewModel.is_db) {
            _nNum = dbToVol(_nNum);
        }
        console.log("saveInfo, _nNum:", _nNum)
        if (_nNum < viewModel.min_keyframe_ui_value) {
            _nNum = viewModel.min_keyframe_ui_value
        }
        if (_nNum > viewModel.max_keyframe_ui_value) {
            _nNum = viewModel.max_keyframe_ui_value
        }
        viewModel.acceptKeyframeValue(String(_nNum))
        keyframeEditDialog.close()
    }
}
