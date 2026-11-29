module alu (
    input  wire [7:0] a,
    input  wire [7:0] b,
    input  wire [2:0] op,
    output reg  [7:0] y,
    output wire       zero,
    output reg        carry
);
    reg [8:0] t;
    always @* begin
        carry = 1'b0;
        t = 9'd0;
        case (op)
            3'd0: begin t = {1'b0, a} + {1'b0, b}; y = t[7:0]; carry = t[8]; end
            3'd1: begin y = a - b; carry = (a < b); end
            3'd2: y = a & b;
            3'd3: y = a | b;
            3'd4: y = a ^ b;
            3'd5: y = a << b[2:0];
            3'd6: y = a >> b[2:0];
            3'd7: y = {7'd0, (a < b)};
        endcase
    end
    assign zero = (y == 8'd0);
endmodule
