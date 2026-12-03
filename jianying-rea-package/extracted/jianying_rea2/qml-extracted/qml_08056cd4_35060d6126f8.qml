nimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import GlobalSettingDialog
import HomeScene

import VECreator
import Purchase
import GeneralBizUI
import account_service
TableRowItem {
    id: root
    property alias firstColumnWidth: root.tableLabelFixWidth
    property alias headerTextColor: root.textColor
    property alias title: root.text
    property alias tip: root.tipText
    property alias lineHeight: root.rowHeight

    property var items: []
    property int selectedIndex: 0

    contentItem : VEComboBox {
        height: root.lineHeight
        textColor:  LVColor.White0
        textFont: LVFont.ButtonSemibold11
        items: root.items
        selectedIndex: root.selectedIndex
        onSelectIndexChanged: {
            root.selectedIndex = selectedIndex
        }
    }
}
