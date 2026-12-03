Mimport QtQuick
import QtQuick.Controls
import FusionUI
import VECreator

LVMenu {
    id: root

    property int selectIndex: 0
    property var strArray:[]
    property bool showCheckIcon: true

    signal sigModeTypeChanged(int type)

    onStrArrayChanged: {
        myModel.clear()
        for(var str in strArray) {
            myModel.append({ title: strArray[str]});
        }
    }

    ListModel {
        id: myModel

        Component.onCompleted: {
            myModel.clear()
            for(var str in strArray) {
                myModel.append({ title: strArray[str]});
            }
        }
    }

    Repeater {
        id: repeater
        model: myModel
        delegate: LVCheckableMenuItem {
            property bool isCurrentItem: root.selectIndex === index
            checked: isCurrentItem && root.visible
            isShowCheckIcon: showCheckIcon
            textFont: LVFont.ButtonSemibold11
            text: title

            onTriggered: {
              root.sigModeTypeChanged(index);
            }
        }
    }
}
