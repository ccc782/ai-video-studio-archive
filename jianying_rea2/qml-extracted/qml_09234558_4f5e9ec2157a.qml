-import QtQuick
import QtQuick.Controls
import QtQuick.Shapes
import FusionUI
import VECreator
import ArticleVideo
import AigcService

Item{
    id: root
    property var aiPromptFormItemViewModel: null

    property int selectedScriptModeIndex: 0
    property bool verticalOrientation: true
    property bool requaredInput: aiPromptFormItemViewModel ? aiPromptFormItemViewModel.item_model.required : false
    property string labelText: aiPromptFormItemViewModel ? aiPromptFormItemViewModel.item_model.label : ""
    
    // 非required or currentIndex非0
    property bool validRequestInput: true

    signal scriptContentChanged()
    
    height: childrenRect.height

    Connections {
        target: aiPromptFormItemViewModel

        function onCurrentItemChanged() {
            root.scriptContentChanged()
        } 
    }
    
    VETextWithTip {
        id: durationLabel
        anchors {
            left: parent.left
        }
        height: 24
        width: root.verticalOrientation ? implicitWidth : Math.min(92,implicitWidth)
        color: LVColor.Text_Secondary
        font: LVFont.TextMedium11
        text: root.labelText
        verticalAlignment: Text.AlignVCenter
        elide: Text.ElideRight
    }
    Text {
        id: requaredLabel
        color: LVColor.Grey3
        font: LVFont.TextMedium11
        height: 24
        width: 1
        anchors.leftMargin: 2
        visible: requaredInput
        text: "<font color=\"#EA3223\">" + "*" + "</font>"
        verticalAlignment: Text.AlignVCenter

        anchors {
            left: durationLabel.right
        }
    }

    Flow {
        id: durationContainer
        anchors {
            left:  parent.left
            leftMargin: root.verticalOrientation ? 0 : 98 + 12
            right: parent.right
            top: root.verticalOrientation ? durationLabel.bottom : parent.top
            topMargin: root.verticalOrientation ? 8 : 0
        }
        property int defaultCheckedIndex: 0
        
        flow: Flow.LeftToRight
        clip: true
        spacing: 8

        ButtonGroup {
            id: childGroup
            exclusive: true
            checkState: Qt.Unchecked
        }
        
        Repeater{
            model: {
                if (!aiPromptFormItemViewModel){
                    return [];
                }
                var stringList = []
                var selectData = aiPromptFormItemViewModel.item_model.items
                for (var k = 0; k < selectData.length; k++) {
                    stringList.push(selectData[k].label)
                }
                return stringList
            }
            delegate: AiCheckButton {
                ButtonGroup.group: childGroup
                height: 24
                text: modelData
                onClicked: {
                    if(aiPromptFormItemViewModel) {
                        aiPromptFormItemViewModel.setCurrentIndex(index);
                    }
                }
                Component.onCompleted: {
                    if (index == durationContainer.defaultCheckedIndex) {
                        checked = true
                        aiPromptFormItemViewModel.setCurrentIndex(index);
                    }
                }
            }
        }
    }
}
