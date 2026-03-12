//**********************************************************************//
//                      Gloria Dominus Deus                             //
//**********************************************************************//
// Authors      : Ilia Mamynov                                          //
// File Name    : 'd2mesh.h'                                       		//
// Date         : Nov 30, 2023                                          //
// Version      : 3.1                                                   //
//                                                                      //
// NOTE: The module MESH PROTOCOLE functions.                           //
//                                                                      //
//**********************************************************************//

#ifndef D2MESH_H
#define D2MESH_H

#include <stdint.h>
#include "main.h"

#define D2M_PROCESS_TIMER   (300000) //ms - 5min
#define D2M_CHECK_TIMER     (D2M_PROCESS_TIMER<<1)


#define PROTOCOL_VERSION        0xd2            // Protocole vesion
#define MAX_RTR_CONNECT         0x80
#define MAX_EDC_CONNECT         0xF8
#define D2M_TX_BUFFER_SIZE      0x600
#define D2M_TX_BUFFER_MASK      (D2M_TX_BUFFER_SIZE-1)
#define D2M_ACK_BUFFER_SIZE     0x400
#define D2M_ACK_BUFFER_MASK     (D2M_ACK_BUFFER_SIZE-1)
#define D2M_CHELLENGE_SIZE      0x30
#define D2M_CHELLENGE_MASK      (D2M_CHELLENGE_SIZE-1)
// Device mode
#define DEVICE_CRD              0x80
#define DEVICE_RTR              0x40
#define DEVICE_EDR              0x20
#define DEVICE_EDC              0x10
#define DEVICE_NUL              0x00
// Pacet mask
#define NEED_ACK_MASK           0x80            // need ACK mask
#define PACK_TYPE_MASK          0x70            // packet type mask
#define PACK_FUNC_MASK          0x7F            // function mask

#include <stdint.h>
#include "basic/basic.h"
#include "cc120x/cc120x.h"

// Packet type
#define MULICAST    0x00                         // Dest - mask,     Source EID
#define UNICAST     0x10                         // Dest - EID,      Source EID
#define UNIPOINT    0x20                         // Dest - EID,      Source IID retranslate
#define P_TO_P      0x30                         // Dest - IID,      Source IID retranslate
#define BROADCAST   0x40                         // Dest - MACmask,  Source IID retranslate


typedef enum
{
    PARENT_REQUEST          =    0x01,           //MULICAST
    UPDATE_RTR              =    0x02,           //MULICAST
    PARENT_RESPONSE         =    0x11,           //UNICAST
    TAKE_CHILD_ID           =    0x12,           //UNICAST
    BECOME_PARENT           =    0x13,           //UNICAST
    DATA_LIST_MAC           =    0x2d,           //UINIPOINT
    ACK                     =    0x30,           //P_TO_P
    TAKE_RTR_ID_REQUEST     =    0x32,           //P_TO_P
    TAKE_RTR_ID_RESPONSE    =    0x33,           //P_TO_P
    TAKE_RTR_ID             =    0x34,           //P_TO_P
    KEEP_A_LIVE             =    0x35,           //P_TO_P
    DATA_LIST_RLOC          =    0x3d,           //P_TO_P
    MESH_TIME_STAMP         =    0x41,           //BROADCAST        
    INSERT_MAP_ROW          =    0x42,           //BROADCAST
    DATA_LIST_BC            =    0x4d,           //BROADCAST

}D2MPacketType_t;

typedef struct
{
    uint8_t MAC[6];
    uint8_t EADR[2];
}EID_t;

typedef struct
{
    uint8_t RLOC[2];
    uint8_t IADR[6];
}IID_t;

typedef __packed struct
{
    uint8_t  Length;
    uint8_t  PacketType;
	uint8_t  DestAddr[8];
    uint8_t  SourceAddr[8];
    uint8_t  FinalSource[2];
    uint8_t  FinalDest[2];
    uint32_t Chellenge;
}D2MHeader_t;

typedef __packed struct
{
    D2MHeader_t Header;
    uint8_t     Data[(RF_BUFFER_SIZE-sizeof(D2MHeader_t))];
}D2MMessage_t;


typedef __packed struct
{
    EID_t       EID;
    IID_t       IID;
    uint8_t     MyEDCID[(MAX_EDC_CONNECT>>3)];
    uint8_t     MyRTRID[(MAX_RTR_CONNECT>>3)];
    uint8_t     ActiveEDCID[(MAX_EDC_CONNECT>>3)];
    uint8_t     ActiveRTRID[(MAX_RTR_CONNECT>>3)];
    uint8_t     AllRTRID[(MAX_RTR_CONNECT>>3)];
    uint8_t     ParentRLOC[2];
    uint8_t     CRDRLOC[2];
    uint8_t     DeviceMode;
    uint8_t     RTRCounter;
    uint8_t     EDCCounter;
    uint8_t     WaitACK;
    uint16_t    ConfigCRC;
}D2M_object;

typedef struct
{
    int8_t  RSSI;
    uint8_t LQI;
}LQI_t;

typedef struct
{
    uint8_t RTRMap[(MAX_RTR_CONNECT>>3)];
    uint8_t IADR[6];
    uint8_t RTRCounter;
}RTRTab_t;

typedef __packed struct
{
    uint8_t     PorencialID[2];
    uint16_t    QualityCoef;
    uint8_t     DeviceAddr[8];
    uint8_t     CRDCounter;
    uint8_t     BestCRDNum;
    uint8_t     DeviceType;
    RTRTab_t    RTRTab[8];
}D2MParentList_t;

 typedef __packed struct
 {
     uint8_t     Length;
     uint8_t     Type;
     uint8_t     Data[(RF_BUFFER_SIZE-sizeof(D2MHeader_t))-2];
 }D2MData_t;

typedef enum
{
    TLV_RLOC = 0,                       //0x00
    TLV_IADR,                           //0x01
    TLV_NEW_ID,                         //0x02
    TLV_DEVICE_MODE,                    //0x03
    TLV_QUAL_COEF,                      //0x04
    TLV_POTENTIAL_RTRID,                //0x05
    TLV_POTENTIAL_EDCID,                //0x06
    TLV_MAP_ROW,                        //0x07
    TLV_MAC,                            //0x08
	TLV_TIMESTAMP,                      //0x09
//    TLV_DEVICE_PREFIX,                  //0x0a
    TLV_DATA,                           //0x0b	
}TLV_t;


void D2MProcess(void);
void D2MCreateNewMessage(D2MPacketType_t packetType, uint8_t* finalMAC, uint8_t* finalRLOC);


#endif //D2MESH_H

