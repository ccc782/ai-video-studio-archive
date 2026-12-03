^import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import GeneralBizUI
Item {
    id: root
    height: capacityEdit.height + 4 + tipsText.height

    property bool isValid: true
    property string tips: ""  // 提示文案
    property bool leftAlign: true  // 提示文案是否和输入框左对齐，若为false则为右对齐
    property alias text: capacityTextInput.text
    property alias placeholderText: capacityTextInput.placeholderText
    property alias rightPadding: capacityTextInput.anchors.rightMargin

    signal inputTextChanged(var text)

    Rectangle {
        id: capacityEdit
        color: LVColor.Black0
        border.color: root.isValid ? LVColor.Black0 : LVColor.State_Negative_Default
        border.width: 1
        radius: 4
        anchors {
            top: parent.top
            left: parent.left
            right: parent.right
        }
        height: 32

         VETextEdit2 {
            id: capacityTextInput
            anchors.fill: parent
            anchors.margins: 1
            clip: true
            maxTextLenth: 12
            width: parent.width
            placeholderText: ""
            onDoTextChanged: {
                var emojireg = text;
		        if(emojireg.startsWith(".")) {
			        emojireg = emojireg.substring(1)
		        }

		        let re = RegExp(/([\\/:*?\"<>|\n\t])/, 'g')
		        if (emojireg.search(re) !== -1) {
			        emojireg = emojireg.replace(re , '')
		        }
		        text = emojireg
                root.inputTextChanged(text)
            }
        }
    }

    Text {
        id: tipsText
        //visible: !root.isValid
        text: root.tips
        font: LVFont.ButtonRegular11
        color: root.isValid ? LVColor.Text_Secondary : LVColor.State_Negative_Default
        anchors {
            top: capacityEdit.bottom
            topMargin: 4
            left: leftAlign ? capacityEdit.left: undefined
            right: leftAlign ? undefined : capacityEdit.right
        }
    }
}
