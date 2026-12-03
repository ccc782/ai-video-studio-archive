@import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import FunctionPanel
import VECreator

import GeneralBizUI
Rectangle
{
    id: root
    height: 28
    //width: image.width + 4 + nameText.width
    implicitWidth: image.width + 4 + nameText.width
    clip: true
    color: LVColor.Clear
    property var viewModel: null
    property var dataModel: null
    property int dataIndex: -1

    property var dataModelIndex: null
    property int unbindType: 0
    property string unbindName: ""
    property int unbindCheckState: 0

    Connections {
        target: dataModel
        function onDataChanged(topLeft, bottomRight, roles)
        {
            var index = topLeft
            if(topLeft !== root.dataModelIndex)
                return

            let role = roles[0]
            if(role !== MultiLanguageUnbindModel.Role_CheckState)
                return;
                
            unbindCheckState = Qt.binding(function(){ 
                return root.dataModel?.data(root.dataModelIndex, MultiLanguageUnbindModel.Role_CheckState) 
            })
        }
    }

    onDataModelChanged: {
        if(dataModel === null || dataModel === undefined)
            return
        if(dataIndex < 0)
            return

        const count = dataModel.rowCount()
        if(dataIndex >= count)
            return 
        
        dataModelIndex = dataModel.index(dataIndex, 0);
        root.unbindType = dataModel.data(root.dataModelIndex, MultiLanguageUnbindModel.Role_Type);
        nameText.text = dataModel.data(root.dataModelIndex, MultiLanguageUnbindModel.Role_Name);

        root.unbindCheckState = dataModel.data(root.dataModelIndex, MultiLanguageUnbindModel.Role_CheckState);
    }

    Image{
        id: image
        width: 12
        height: 12
        sourceSize: Qt.size(width, height)
        readonly property var icons: [
            "qrc:/FunctionPanel/resources/checkbox_unchecked.svg", 
            "qrc:/FunctionPanel/resources/checkbox_checked.svg", 
            "qrc:/FunctionPanel/resources/checkbox_checked_part.svg"]
        anchors{
            left: parent.left
            verticalCenter: parent.verticalCenter
        }
        source: icons[root.unbindCheckState]
    }

    Text{
        id: nameText
        anchors{
            left: image.right
            right: parent.right
            leftMargin: 4
            verticalCenter: parent.verticalCenter
        }
        width: root.width
        font: LVFont.ButtonRegular11
        color: LVColor.White0_Text_Primary
        text: root.unbindName
        verticalAlignment: Text.AlignVCenter
        elide: Text.ElideRight

        LVToolTip {
            anchors.fill: parent
            visible: parent.truncated
            text: parent.text
        }
    }

    MouseArea{
        anchors.fill: parent
        onClicked: {
            root.viewModel.comboBoxClickedItem(root.unbindType, root.unbindCheckState)
        }
    }
}